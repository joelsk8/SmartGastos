import { isValidISODate, isValidTime } from './dates';
import type { FieldErrors } from './errors';
import { MAX_AMOUNT } from './money';
import { normalizeText } from './text';
import type { Catalogs, Expense, ExpenseInput } from './types';

export const LIMITS = {
  descriptionMax: 120,
  noteMax: 500,
  nameMax: 40,
} as const;

/** Recorta espacios y normaliza valores opcionales antes de validar/guardar. */
export function normalizeExpenseInput(input: ExpenseInput): ExpenseInput {
  return {
    ...input,
    description: input.description.trim().replace(/\s+/g, ' '),
    note: input.note.trim(),
    subcategoryId: input.subcategoryId || null,
  };
}

/**
 * Valida un gasto contra los catálogos. Un elemento archivado solo se acepta
 * si el gasto original ya lo tenía (para poder editar gastos antiguos).
 */
export function validateExpense(
  input: ExpenseInput,
  catalogs: Catalogs,
  original: Expense | null = null,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    errors.amount = 'Ingresa un valor mayor a cero';
  } else if (input.amount > MAX_AMOUNT) {
    errors.amount = 'El valor es demasiado alto';
  }

  if (!input.description) errors.description = 'Escribe una descripción';
  else if (input.description.length > LIMITS.descriptionMax) {
    errors.description = `Máximo ${LIMITS.descriptionMax} caracteres`;
  }

  if (!isValidISODate(input.date)) errors.date = 'Fecha inválida';
  if (!isValidTime(input.time)) errors.time = 'Hora inválida';

  const category = catalogs.categories.find((c) => c.id === input.categoryId);
  if (!category) {
    errors.categoryId = 'Selecciona una categoría';
  } else if (category.archived && original?.categoryId !== category.id) {
    errors.categoryId = 'La categoría está archivada';
  } else if (input.subcategoryId) {
    const sub = category.subcategories.find((s) => s.id === input.subcategoryId);
    if (!sub) errors.subcategoryId = 'La subcategoría no pertenece a la categoría';
    else if (sub.archived && original?.subcategoryId !== sub.id) {
      errors.subcategoryId = 'La subcategoría está archivada';
    }
  }

  const account = catalogs.accounts.find((a) => a.id === input.accountId);
  if (!account) errors.accountId = 'Selecciona una cuenta';
  else if (account.archived && original?.accountId !== account.id) {
    errors.accountId = 'La cuenta está archivada';
  }

  const method = catalogs.paymentMethods.find((m) => m.id === input.paymentMethodId);
  if (!method) errors.paymentMethodId = 'Selecciona un método de pago';
  else if (method.archived && original?.paymentMethodId !== method.id) {
    errors.paymentMethodId = 'El método de pago está archivado';
  }

  if (input.note.length > LIMITS.noteMax) errors.note = `Máximo ${LIMITS.noteMax} caracteres`;

  return errors;
}

/** Valida el nombre de un elemento de catálogo; devuelve el mensaje de error o null. */
export function validateCatalogName(
  name: string,
  siblings: ReadonlyArray<{ id: string; name: string }>,
  selfId: string | null = null,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Escribe un nombre';
  if (trimmed.length > LIMITS.nameMax) return `Máximo ${LIMITS.nameMax} caracteres`;
  const key = normalizeText(trimmed);
  if (siblings.some((s) => s.id !== selfId && normalizeText(s.name) === key)) {
    return 'Ya existe un elemento con ese nombre';
  }
  return null;
}

export function isValidColor(color: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(color);
}
