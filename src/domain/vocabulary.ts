import type { FieldErrors } from './errors';
import { ACCOUNT_KEYWORDS, CONNECTORS, PAYMENT_METHOD_KEYWORDS, RELATIVE_DATES, STOPWORDS } from './quickEntry/keywords';
import type { QuickEntryResult } from './quickEntry/types';
import { normalizeText } from './text';
import type { Catalogs, CatalogEntry, ID, VocabularyInput, VocabularyTerm } from './types';

export const VOCABULARY_LIMITS = { termMax: 40, maxWords: 4 } as const;

/** Palabras significativas de un texto: minúsculas, sin tildes, signos ni conectores ("de", "la"). */
export function phraseWords(text: string): string[] {
  return normalizeText(text)
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w));
}

/** Clave con la que se compara y se guarda un término ("Pan de bono" → "pan bono"). */
export function normalizeTerm(text: string): string {
  return phraseWords(text).join(' ');
}

function catalogOwner(normalized: string, items: readonly CatalogEntry[], keywords: Record<string, string[]>): CatalogEntry | null {
  return (
    items.find(
      (item) =>
        !item.archived &&
        (normalizeTerm(item.name) === normalized || (keywords[item.id] ?? []).some((k) => normalizeTerm(k) === normalized)),
    ) ?? null
  );
}

/**
 * Valida un término del vocabulario. Evita conflictos: términos repetidos,
 * palabras que ya identifican una cuenta o un método (se interpretarían
 * primero como tales), números (se confundirían con el valor) y palabras
 * reservadas (fechas relativas, conectores).
 */
export function validateVocabulary(
  input: VocabularyInput,
  catalogs: Catalogs,
  existing: readonly VocabularyTerm[],
  selfId: ID | null = null,
): FieldErrors {
  const errors: FieldErrors = {};
  const term = input.term.trim();
  const words = phraseWords(term);
  const normalized = words.join(' ');

  if (!term) errors.term = 'Escribe una palabra o expresión';
  else if (term.length > VOCABULARY_LIMITS.termMax) errors.term = `Máximo ${VOCABULARY_LIMITS.termMax} caracteres`;
  else if (!normalized) errors.term = 'Usa al menos una palabra con significado';
  else if (words.length > VOCABULARY_LIMITS.maxWords) errors.term = `Máximo ${VOCABULARY_LIMITS.maxWords} palabras`;
  else if (words.some((w) => /\d/.test(w))) errors.term = 'No uses números: se confundirían con el valor del gasto';
  else if (words.length === 1 && (normalized in RELATIVE_DATES || CONNECTORS.has(normalized))) {
    errors.term = `“${term}” ya tiene un uso especial en el registro rápido`;
  } else {
    const account = catalogOwner(normalized, catalogs.accounts, ACCOUNT_KEYWORDS);
    const method = catalogOwner(normalized, catalogs.paymentMethods, PAYMENT_METHOD_KEYWORDS);
    const duplicate = existing.find((t) => t.id !== selfId && t.normalized === normalized);
    if (account) errors.term = `“${term}” ya identifica la cuenta ${account.name}`;
    else if (method) errors.term = `“${term}” ya identifica el método ${method.name}`;
    else if (duplicate) {
      const category = catalogs.categories.find((c) => c.id === duplicate.categoryId);
      errors.term = `Ya existe “${duplicate.term}”${category ? ` (→ ${category.name})` : ''}`;
    }
  }

  const original = selfId ? existing.find((t) => t.id === selfId) : undefined;
  const category = catalogs.categories.find((c) => c.id === input.categoryId);
  if (!category) errors.categoryId = 'Selecciona una categoría';
  else if (category.archived && original?.categoryId !== category.id) errors.categoryId = 'La categoría está archivada';
  else if (input.subcategoryId) {
    const sub = category.subcategories.find((s) => s.id === input.subcategoryId);
    if (!sub) errors.subcategoryId = 'La subcategoría no pertenece a la categoría';
    else if (sub.archived && original?.subcategoryId !== sub.id) errors.subcategoryId = 'La subcategoría está archivada';
  }
  return errors;
}

/** Nombre legible del destino de un término: "Alimentación › Merienda". */
export function vocabularyTarget(term: Pick<VocabularyTerm, 'categoryId' | 'subcategoryId'>, catalogs: Pick<Catalogs, 'categories'>): string {
  const category = catalogs.categories.find((c) => c.id === term.categoryId);
  if (!category) return 'Categoría eliminada';
  const sub = category.subcategories.find((s) => s.id === term.subcategoryId);
  return sub ? `${category.name} › ${sub.name}` : category.name;
}

const SUGGESTION_MAX_WORDS = 2;

/**
 * Aprende de las correcciones: si el registro rápido no reconoció la
 * categoría (o el usuario la cambió) y la descripción es una palabra o
 * expresión corta, propone asociarla a la categoría que el usuario eligió.
 * Devuelve null si no hay nada útil que aprender.
 */
export function suggestVocabulary(
  parsed: QuickEntryResult,
  saved: { categoryId: ID; subcategoryId: ID | null },
  catalogs: Catalogs,
  vocabulary: readonly VocabularyTerm[],
): VocabularyInput | null {
  const categoryMatch = parsed.matches.find((m) => m.field === 'category');
  const sameTarget = parsed.categoryId === saved.categoryId && (parsed.subcategoryId ?? null) === (saved.subcategoryId ?? null);
  if (sameTarget && categoryMatch?.certain) return null;

  const description = parsed.description?.trim() ?? '';
  const words = phraseWords(description);
  if (words.length === 0 || words.length > SUGGESTION_MAX_WORDS) return null;

  const suggestion: VocabularyInput = {
    term: description.toLocaleLowerCase('es-CO'),
    categoryId: saved.categoryId,
    subcategoryId: saved.subcategoryId ?? null,
  };
  return Object.keys(validateVocabulary(suggestion, catalogs, vocabulary)).length === 0 ? suggestion : null;
}
