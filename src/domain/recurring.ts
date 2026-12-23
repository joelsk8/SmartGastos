import { addDays, diffDays, isValidISODate, parseISODate, toISODate } from './dates';
import type { FieldErrors } from './errors';
import { validateExpense } from './validation';
import type { Catalogs, ExpenseInput, ISODate, RecurringExpense, RecurringFrequency, RecurringInput, TimeOfDay } from './types';

export const RECURRING_FREQUENCIES: RecurringFrequency[] = ['week', 'month', 'year'];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  week: 'Semanal',
  month: 'Mensual',
  year: 'Anual',
};

/** Días hacia adelante en que un recurrente se muestra como "próximo". */
export const RECURRING_UPCOMING_DAYS = 7;

/** Día del mes que se toma como referencia al fijar la próxima fecha. */
export function anchorDayOf(date: ISODate): number {
  return parseISODate(date).getDate();
}

/** Fecha en el mes indicado, con el día ajustado al último día si no existe (31 → 28/29/30). */
function clampedDate(year: number, month: number, day: number): ISODate {
  const last = new Date(year, month + 1, 0).getDate();
  return toISODate(new Date(year, month, Math.min(day, last)));
}

/**
 * Siguiente ocurrencia. Mensual y anual respetan el día de referencia:
 * 31 ene → 28 feb → 31 mar (no se "corre" al 28 para siempre).
 */
export function nextOccurrence(date: ISODate, frequency: RecurringFrequency, anchorDay: number): ISODate {
  if (frequency === 'week') return addDays(date, 7);
  const d = parseISODate(date);
  const months = frequency === 'month' ? 1 : 12;
  return clampedDate(d.getFullYear(), d.getMonth() + months, anchorDay);
}

export type RecurringState = 'inactive' | 'overdue' | 'due' | 'upcoming' | 'scheduled';

export interface RecurringStatus {
  recurring: RecurringExpense;
  state: RecurringState;
  /** Días hasta la próxima fecha (negativo = vencido). */
  daysUntil: number;
  /** Ocurrencias pendientes hasta hoy (incluida la próxima si ya venció). */
  pendingCount: number;
}

const MAX_PENDING_COUNT = 99;

export function recurringStatus(recurring: RecurringExpense, today: ISODate): RecurringStatus {
  const daysUntil = diffDays(today, recurring.nextDate);
  let pendingCount = 0;
  let cursor = recurring.nextDate;
  while (cursor <= today && pendingCount < MAX_PENDING_COUNT) {
    pendingCount += 1;
    cursor = nextOccurrence(cursor, recurring.frequency, recurring.anchorDay);
  }
  const state: RecurringState = !recurring.active
    ? 'inactive'
    : daysUntil < 0
      ? 'overdue'
      : daysUntil === 0
        ? 'due'
        : daysUntil <= RECURRING_UPCOMING_DAYS
          ? 'upcoming'
          : 'scheduled';
  return { recurring, state, daysUntil, pendingCount };
}

/** Recurrentes activos vencidos o próximos (7 días), del más urgente al menos urgente. */
export function pendingRecurring(list: readonly RecurringExpense[], today: ISODate): RecurringStatus[] {
  return list
    .map((r) => recurringStatus(r, today))
    .filter((s) => s.state === 'overdue' || s.state === 'due' || s.state === 'upcoming')
    .sort((a, b) => a.recurring.nextDate.localeCompare(b.recurring.nextDate) || a.recurring.description.localeCompare(b.recurring.description, 'es'));
}

/** Texto corto del estado: "Vence hoy", "Vencido hace 3 días", "En 5 días". */
export function recurringDueText(status: RecurringStatus): string {
  const { daysUntil, state } = status;
  if (state === 'inactive') return 'Desactivado';
  if (daysUntil === 0) return 'Vence hoy';
  if (daysUntil === 1) return 'Mañana';
  if (daysUntil < 0) return daysUntil === -1 ? 'Vencido ayer' : `Vencido hace ${-daysUntil} días`;
  return `En ${daysUntil} días`;
}

/** Gasto que genera una ocurrencia (siempre con la fecha de la ocurrencia, no la de hoy). */
export function recurringToExpenseInput(recurring: RecurringInput, date: ISODate, time: TimeOfDay): ExpenseInput {
  return {
    amount: recurring.amount,
    description: recurring.description.trim(),
    date,
    time,
    categoryId: recurring.categoryId,
    subcategoryId: recurring.subcategoryId || null,
    accountId: recurring.accountId,
    paymentMethodId: recurring.paymentMethodId,
    note: '',
  };
}

/**
 * Valida un recurrente con las mismas reglas de un gasto. Al editar, los
 * elementos archivados que ya tenía siguen siendo válidos.
 */
export function validateRecurring(input: RecurringInput, catalogs: Catalogs, original: RecurringExpense | null = null): FieldErrors {
  const asExpense = recurringToExpenseInput(input, isValidISODate(input.nextDate) ? input.nextDate : '2000-01-01', '00:00');
  const originalAsExpense = original
    ? { ...recurringToExpenseInput(original, original.nextDate, '00:00'), id: original.id, createdAt: '', updatedAt: '' }
    : null;
  const { date: _date, time: _time, note: _note, ...errors } = validateExpense(asExpense, catalogs, originalAsExpense);
  if (!isValidISODate(input.nextDate)) errors.nextDate = 'Fecha inválida';
  if (!RECURRING_FREQUENCIES.includes(input.frequency)) errors.frequency = 'Frecuencia inválida';
  return errors;
}

/** Normaliza la entrada: recorta la descripción y vacía la subcategoría opcional. */
export function normalizeRecurringInput(input: RecurringInput): RecurringInput {
  return {
    description: input.description.trim().replace(/\s+/g, ' '),
    amount: input.amount,
    categoryId: input.categoryId,
    subcategoryId: input.subcategoryId || null,
    accountId: input.accountId,
    paymentMethodId: input.paymentMethodId,
    frequency: input.frequency,
    nextDate: input.nextDate,
    active: input.active,
  };
}
