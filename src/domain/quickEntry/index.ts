import { SmartQuickEntryParser } from './parser';
import type { QuickEntryParser, QuickEntryResult } from './types';

export type {
  QuickEntryAmbiguity,
  QuickEntryContext,
  QuickEntryField,
  QuickEntryFields,
  QuickEntryMatch,
  QuickEntryOption,
  QuickEntryParser,
  QuickEntryResult,
} from './types';

/** Intérprete activo de la aplicación (sustituible sin tocar la UI). */
export const quickEntryParser: QuickEntryParser = new SmartQuickEntryParser();

/**
 * El resultado basta para guardar sin abrir el formulario: valor, categoría,
 * cuenta y método reconocidos con certeza y sin ambigüedades.
 */
export function isCompleteQuickEntry(result: QuickEntryResult): boolean {
  const required = ['amount', 'category', 'account', 'paymentMethod'] as const;
  return (
    result.ambiguities.length === 0 &&
    Boolean(result.amount && result.categoryId && result.accountId && result.paymentMethodId && result.description) &&
    required.every((field) => result.matches.some((m) => m.field === field && m.certain))
  );
}
