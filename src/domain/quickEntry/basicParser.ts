import { capitalize } from '../dates';
import { parseAmount } from '../money';
import { normalizeText } from '../text';
import type { QuickEntryContext, QuickEntryParser, QuickEntryResult } from './types';

interface Named {
  id: string;
  name: string;
  archived: boolean;
}

interface Match<T> {
  item: T;
  start: number;
  length: number;
}

/** Busca el nombre más largo (en palabras) que aparezca completo en los tokens. */
function findLongestMatch<T extends Named>(tokens: readonly string[], items: readonly T[], used: ReadonlySet<number>): Match<T> | null {
  let best: Match<T> | null = null;
  for (const item of items) {
    if (item.archived) continue;
    const words = normalizeText(item.name).split(' ');
    if (best && words.length <= best.length) continue;
    for (let start = 0; start + words.length <= tokens.length; start++) {
      const fits = words.every((w, i) => !used.has(start + i) && tokens[start + i] === w);
      if (fits) {
        best = { item, start, length: words.length };
        break;
      }
    }
  }
  return best;
}

function markUsed(used: Set<number>, match: Match<unknown>) {
  for (let i = 0; i < match.length; i++) used.add(match.start + i);
}

/**
 * Intérprete básico (Fase 1): reconoce el primer valor numérico y nombres
 * exactos de cuenta, método de pago, subcategoría y categoría. Las palabras
 * restantes forman la descripción.
 */
export class BasicQuickEntryParser implements QuickEntryParser {
  parse(text: string, context: QuickEntryContext): QuickEntryResult {
    const original = text.trim().split(/\s+/).filter(Boolean);
    const tokens = original.map(normalizeText);
    const used = new Set<number>();
    const result: QuickEntryResult = {};

    const amountIndex = original.findIndex((t) => parseAmount(t) !== null);
    if (amountIndex >= 0) {
      result.amount = parseAmount(original[amountIndex] ?? '') ?? undefined;
      used.add(amountIndex);
    }

    // Cuenta y método se buscan sobre los mismos tokens: "efectivo" puede ser ambos.
    const shared = new Set(used);
    const account = findLongestMatch(tokens, context.accounts, shared);
    const method = findLongestMatch(tokens, context.paymentMethods, shared);
    if (account) {
      result.accountId = account.item.id;
      markUsed(used, account);
    }
    if (method) {
      result.paymentMethodId = method.item.id;
      markUsed(used, method);
    }

    const subcategories = context.categories
      .filter((c) => !c.archived)
      .flatMap((c) => c.subcategories.map((s) => ({ ...s, categoryId: c.id })));
    const sub = findLongestMatch(tokens, subcategories, used);
    if (sub) {
      result.categoryId = sub.item.categoryId;
      result.subcategoryId = sub.item.id;
      markUsed(used, sub);
    } else {
      const category = findLongestMatch(tokens, context.categories, used);
      if (category) {
        result.categoryId = category.item.id;
        result.subcategoryId = null;
        markUsed(used, category);
      }
    }

    const rest = original.filter((_, i) => !used.has(i)).join(' ');
    if (rest) result.description = capitalize(rest);
    else if (sub) result.description = sub.item.name;

    return result;
  }
}
