import type { ID, RecurringExpense } from '../domain/types';

type ReferenceField = 'categoryId' | 'subcategoryId' | 'accountId' | 'paymentMethodId';

/** Recurrentes que usan un elemento de catálogo (cuentan como uso: no se puede eliminar, solo archivar). */
export function countRecurringUsage(recurring: readonly RecurringExpense[], field: ReferenceField, id: ID): number {
  return recurring.filter((r) => r[field] === id).length;
}