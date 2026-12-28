import { addDays, capitalize, toISODate } from '../dates';
import { formatCOP, parseAmount } from '../money';
import { editDistance, normalizeText } from '../text';
import type { Account, CatalogEntry, Category, VocabularyTerm } from '../types';
import { phraseWords } from '../vocabulary';
import {
  ACCOUNT_KEYWORDS,
  CATEGORY_KEYWORDS,
  CREDIT_CARD_KEYWORDS,
  CONNECTORS,
  PAYMENT_METHOD_KEYWORDS,
  RELATIVE_DATES,
  STOPWORDS,
  SUBCATEGORY_KEYWORDS,
} from './keywords';
import type {
  QuickEntryContext,
  QuickEntryFields,
  QuickEntryMatch,
  QuickEntryOption,
  QuickEntryParser,
  QuickEntryResult,
} from './types';

type EntityField = 'account' | 'paymentMethod' | 'category';

interface Phrase {
  words: string[];
  /** Puntaje de una coincidencia exacta con esta frase. */
  score: number;
}

interface Entity {
  field: EntityField;
  id: string;
  label: string;
  patch: QuickEntryFields;
  phrases: Phrase[];
}

interface Candidate {
  entity: Entity;
  /** Posiciones (índices de token) que cubre. */
  positions: number[];
  score: number;
  certain: boolean;
}

interface Token {
  original: string;
  /** Normalizado y sin signos de puntuación. */
  clean: string;
}

const SCORE = {
  /** Vocabulario enseñado por el usuario: siempre gana. */
  user: 5,
  aliasExact: 4,
  nameExact: 3,
  fuzzyPenalty: 1.5,
  partial: 1,
} as const;

/** Más palabras cubiertas = más específico; a igual longitud, mayor puntaje. */
function compareCandidates(a: { positions: number[]; score: number }, b: { positions: number[]; score: number }): number {
  return b.positions.length - a.positions.length || b.score - a.score;
}

const MULTIPLIER_WORDS = new Set(['k', 'mil', 'millon', 'millones']);

/** Compara una palabra escrita con una palabra conocida: exacta (o plural) o aproximada. */
function compareWord(token: string, word: string): 'exact' | 'fuzzy' | null {
  if (token === word) return 'exact';
  if (token === `${word}s` || token === `${word}es` || word === `${token}s` || word === `${token}es`) return 'exact';
  if (word.length >= 5 && token.length >= 4) {
    const allowed = word.length >= 9 ? 2 : 1;
    if (editDistance(token, word, allowed) <= allowed) return 'fuzzy';
  }
  return null;
}

function activeEntries<T extends CatalogEntry>(items: readonly T[]): T[] {
  return items.filter((i) => !i.archived);
}

function catalogEntities(field: 'account' | 'paymentMethod', items: readonly CatalogEntry[], keywords: Record<string, string[]>): Entity[] {
  return activeEntries(items).map((item) => ({
    field,
    id: item.id,
    label: item.name,
    patch: field === 'account' ? { accountId: item.id } : { paymentMethodId: item.id },
    phrases: [
      { words: phraseWords(item.name), score: SCORE.nameExact },
      ...(keywords[item.id] ?? []).map((k) => ({ words: phraseWords(k), score: SCORE.aliasExact })),
    ],
  }));
}

function accountKeywords(accounts: readonly Account[]): Record<string, string[]> {
  const cards = accounts.filter((a) => a.kind === 'credit').map((a) => [a.id, [...(ACCOUNT_KEYWORDS[a.id] ?? []), ...CREDIT_CARD_KEYWORDS]]);
  return { ...ACCOUNT_KEYWORDS, ...Object.fromEntries(cards) };
}

function categoryEntities(categories: readonly Category[], vocabulary: readonly VocabularyTerm[]): Entity[] {
  // Términos del usuario: van a la subcategoría si sigue activa; si no, a la categoría.
  const userPhrases = new Map<string, Phrase[]>();
  for (const t of vocabulary) {
    const category = categories.find((c) => c.id === t.categoryId && !c.archived);
    if (!category) continue;
    const sub = category.subcategories.find((s) => s.id === t.subcategoryId && !s.archived);
    const target = sub?.id ?? category.id;
    userPhrases.set(target, [...(userPhrases.get(target) ?? []), { words: t.normalized.split(' ').filter(Boolean), score: SCORE.user }]);
  }
  const entities: Entity[] = [];
  for (const c of activeEntries(categories)) {
    entities.push({
      field: 'category',
      id: c.id,
      label: c.name,
      patch: { categoryId: c.id, subcategoryId: null },
      phrases: [
        { words: phraseWords(c.name), score: SCORE.nameExact },
        ...(CATEGORY_KEYWORDS[c.id] ?? []).map((k) => ({ words: phraseWords(k), score: SCORE.aliasExact })),
        ...(userPhrases.get(c.id) ?? []),
      ],
    });
    for (const s of c.subcategories.filter((sub) => !sub.archived)) {
      entities.push({
        field: 'category',
        id: s.id,
        label: `${c.name} › ${s.name}`,
        patch: { categoryId: c.id, subcategoryId: s.id },
        phrases: [
          { words: phraseWords(s.name), score: SCORE.nameExact },
          ...(SUBCATEGORY_KEYWORDS[s.id] ?? []).map((k) => ({ words: phraseWords(k), score: SCORE.aliasExact })),
          ...(userPhrases.get(s.id) ?? []),
        ],
      });
    }
  }
  return entities;
}

/**
 * Intérprete de registro rápido. Reconoce:
 * - valor: `18000`, `18.000`, `$18.000`, `18k`, `18 mil`, `1,5m`;
 * - fecha relativa: `hoy`, `ayer`, `anteayer`;
 * - palabras enseñadas por el usuario (vocabulario personal), con prioridad;
 * - cuenta, método, categoría y subcategoría por nombre o por palabras
 *   habituales ("uber" → Taxi y apps), sin importar mayúsculas, tildes,
 *   plurales ni un error de tipeo;
 * - el resto del texto como descripción.
 * Cuando un fragmento coincide igual de bien con varias opciones, no elige:
 * devuelve una ambigüedad para que el usuario decida.
 */
export class SmartQuickEntryParser implements QuickEntryParser {
  parse(text: string, context: QuickEntryContext): QuickEntryResult {
    const tokens: Token[] = text
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((original) => ({ original, clean: normalizeText(original).replace(/[^\p{L}\p{N}]/gu, '') }));
    const result: QuickEntryResult = { matches: [], ambiguities: [] };
    /** Tokens ya interpretados (no se vuelven a usar para otro campo). */
    const used = new Set<number>();
    /** Tokens que no forman parte de la descripción. */
    const consumed = new Set<number>();

    this.parseAmount(tokens, result, used, consumed);
    this.parseDate(tokens, context.now, result, used, consumed);

    // Cuenta y método se evalúan sobre los mismos tokens: "efectivo" puede ser ambos.
    const snapshot = new Set(used);
    const accountPick = this.resolve(tokens, catalogEntities('account', context.accounts, accountKeywords(context.accounts)), snapshot, result);
    const methodPick = this.resolve(tokens, catalogEntities('paymentMethod', context.paymentMethods, PAYMENT_METHOD_KEYWORDS), snapshot, result);
    for (const pick of [accountPick, methodPick]) {
      if (!pick) continue;
      this.apply(pick, tokens, result);
      for (const p of pick.positions) {
        used.add(p);
        consumed.add(p);
      }
      // "con nequi", "en efectivo": la preposición tampoco es descripción.
      const before = Math.min(...pick.positions) - 1;
      if (before >= 0 && !used.has(before) && CONNECTORS.has(tokens[before]?.clean ?? '')) {
        used.add(before);
        consumed.add(before);
      }
    }

    if (result.accountId && !result.paymentMethodId) {
      const account = context.accounts.find((a): a is Account => a.id === result.accountId);
      const method = context.paymentMethods.find((m) => m.id === account?.defaultPaymentMethodId && !m.archived);
      const methodAmbiguous = result.ambiguities.some((a) => a.field === 'paymentMethod');
      if (method && !methodAmbiguous) {
        result.paymentMethodId = method.id;
        result.matches.push({ field: 'paymentMethod', text: '', label: `${method.name} (por defecto)`, certain: true });
      }
    }

    const categoryPick = this.resolve(tokens, categoryEntities(context.categories, context.vocabulary ?? []), used, result);
    if (categoryPick) {
      this.apply(categoryPick, tokens, result);
      for (const p of categoryPick.positions) used.add(p);
    }

    const description = this.description(tokens, consumed);
    if (description) result.description = description;
    else if (categoryPick) result.description = capitalize(categoryPick.positions.map((p) => tokens[p]?.original).join(' '));

    return result;
  }

  private parseAmount(tokens: Token[], result: QuickEntryResult, used: Set<number>, consumed: Set<number>) {
    interface AmountCandidate {
      positions: number[];
      value: number;
      strong: boolean;
      text: string;
    }
    const candidates: AmountCandidate[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) continue;
      const next = tokens[i + 1];
      if (next && MULTIPLIER_WORDS.has(next.clean) && /^\$?\d/.test(token.original)) {
        const value = parseAmount(`${token.original}${next.clean}`);
        if (value !== null) {
          candidates.push({ positions: [i, i + 1], value, strong: true, text: `${token.original} ${next.original}` });
          i += 1;
          continue;
        }
      }
      const value = parseAmount(token.original);
      if (value === null) continue;
      const marked = /[$.,]|k$|mil$|m$/i.test(token.original);
      candidates.push({ positions: [i], value, strong: marked || value >= 1000, text: token.original });
    }

    const strong = candidates.filter((c) => c.strong);
    const weak = candidates.filter((c) => !c.strong && c.value >= 100);
    let chosen: AmountCandidate | undefined;
    let certain = true;
    if (strong.length === 1) chosen = strong[0];
    else if (strong.length > 1) {
      result.ambiguities.push({
        field: 'amount',
        text: strong.map((c) => c.text).join(', '),
        options: strong.map((c) => ({ label: formatCOP(c.value), patch: { amount: c.value } })),
      });
      for (const c of strong) c.positions.forEach((p) => (used.add(p), consumed.add(p)));
    } else if (weak.length === 1) {
      chosen = weak[0];
      certain = false;
    }
    if (chosen) {
      result.amount = chosen.value;
      result.matches.push({ field: 'amount', text: chosen.text, label: formatCOP(chosen.value), certain });
      chosen.positions.forEach((p) => (used.add(p), consumed.add(p)));
    }
  }

  private parseDate(tokens: Token[], now: Date, result: QuickEntryResult, used: Set<number>, consumed: Set<number>) {
    const index = tokens.findIndex((t, i) => !used.has(i) && t.clean in RELATIVE_DATES);
    const token = tokens[index];
    if (!token) return;
    const offset = RELATIVE_DATES[token.clean] ?? 0;
    result.date = addDays(toISODate(now), offset);
    result.matches.push({ field: 'date', text: token.original, label: capitalize(token.clean), certain: true });
    used.add(index);
    consumed.add(index);
  }

  /** Encuentra la mejor entidad del grupo; si hay empate entre varias, registra la ambigüedad. */
  private resolve(tokens: Token[], entities: Entity[], used: ReadonlySet<number>, result: QuickEntryResult): Candidate | null {
    const content = tokens.map((_, i) => i).filter((i) => !used.has(i) && tokens[i]?.clean && !STOPWORDS.has(tokens[i]?.clean ?? ''));
    const best = new Map<string, Candidate>();
    const consider = (candidate: Candidate) => {
      const current = best.get(candidate.entity.id);
      if (!current || compareCandidates(candidate, current) < 0) {
        best.set(candidate.entity.id, candidate);
      }
    };

    for (const entity of entities) {
      for (const phrase of entity.phrases) {
        const k = phrase.words.length;
        if (!k) continue;
        for (let start = 0; start + k <= content.length; start++) {
          const positions = content.slice(start, start + k);
          let exact = true;
          let fits = true;
          for (let w = 0; w < k; w++) {
            const cmp = compareWord(tokens[positions[w] ?? -1]?.clean ?? '', phrase.words[w] ?? '');
            if (!cmp) {
              fits = false;
              break;
            }
            if (cmp === 'fuzzy') exact = false;
          }
          if (fits) {
            consider({ entity, positions, score: exact ? phrase.score : phrase.score - SCORE.fuzzyPenalty, certain: exact });
          } else if (k >= 2) {
            // Nombre parcial: "tarjeta" → Tarjeta débito o cualquier tarjeta de crédito.
            for (const position of content) {
              if (tokens[position]?.clean === phrase.words[0]) {
                consider({ entity, positions: [position], score: SCORE.partial, certain: false });
              }
            }
          }
        }
      }
    }

    const candidates = [...best.values()].sort(compareCandidates);
    const top = candidates[0];
    if (!top) return null;
    const tied = candidates.filter((c) => c.score === top.score && c.positions.length === top.positions.length);
    if (tied.length > 1) {
      const options: QuickEntryOption[] = tied.map((c) => ({ label: c.entity.label, patch: c.entity.patch }));
      const spans = [...new Set(tied.map((c) => c.positions.map((p) => tokens[p]?.original).join(' ')))];
      result.ambiguities.push({ field: top.entity.field, text: spans.join(', '), options });
      return null;
    }
    return top;
  }

  private apply(candidate: Candidate, tokens: Token[], result: QuickEntryResult) {
    Object.assign(result, candidate.entity.patch);
    const match: QuickEntryMatch = {
      field: candidate.entity.field,
      text: candidate.positions.map((p) => tokens[p]?.original).join(' '),
      label: candidate.entity.label,
      certain: candidate.certain,
    };
    result.matches.push(match);
  }

  private description(tokens: Token[], consumed: ReadonlySet<number>): string {
    const words = tokens.filter((_, i) => !consumed.has(i)).map((t) => t.original);
    const isFiller = (word: string) => {
      const clean = normalizeText(word);
      return STOPWORDS.has(clean) || CONNECTORS.has(clean);
    };
    while (words.length && isFiller(words[0] ?? '')) words.shift();
    while (words.length && isFiller(words[words.length - 1] ?? '')) words.pop();
    const text = words.join(' ').replace(/^[,.;:\-]+|[,.;:\-]+$/g, '').trim();
    return text ? capitalize(text) : '';
  }
}
