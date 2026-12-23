import type { LastUsed } from '../../data/settingsRepository';
import { currentTime, todayISO } from '../../domain/dates';
import type { QuickEntryFields } from '../../domain/quickEntry';
import type { CatalogEntry, Catalogs, Expense, ExpenseInput, ID } from '../../domain/types';

/** Estado editable del formulario; `amount` es null mientras el campo está vacío. */
export interface ExpenseFormState {
  amount: number | null;
  description: string;
  date: string;
  time: string;
  categoryId: ID;
  subcategoryId: ID | null;
  accountId: ID;
  paymentMethodId: ID;
  note: string;
}

function pickDefault(items: readonly CatalogEntry[], preferred: ID | null): ID {
  const active = items.filter((i) => !i.archived);
  return active.find((i) => i.id === preferred)?.id ?? active[0]?.id ?? '';
}

/**
 * Estado inicial del formulario: edición (copia el gasto), duplicado (copia
 * la plantilla con fecha y hora actuales) o nuevo (valores por defecto).
 */
export function initialFormState(
  expense: Expense | null,
  catalogs: Catalogs,
  lastUsed: LastUsed,
  now: Date = new Date(),
  template: Expense | null = null,
): ExpenseFormState {
  if (template) {
    return { ...initialFormState(template, catalogs, lastUsed, now), date: todayISO(now), time: currentTime(now) };
  }
  if (expense) {
    return {
      amount: expense.amount,
      description: expense.description,
      date: expense.date,
      time: expense.time,
      categoryId: expense.categoryId,
      subcategoryId: expense.subcategoryId,
      accountId: expense.accountId,
      paymentMethodId: expense.paymentMethodId,
      note: expense.note,
    };
  }
  return {
    amount: null,
    description: '',
    date: todayISO(now),
    time: currentTime(now),
    categoryId: '',
    subcategoryId: null,
    accountId: pickDefault(catalogs.accounts, lastUsed.accountId),
    paymentMethodId: pickDefault(catalogs.paymentMethods, lastUsed.paymentMethodId),
    note: '',
  };
}

/** Combina el resultado del intérprete rápido con el estado actual (solo los campos reconocidos). */
export function applyQuickEntry(state: ExpenseFormState, result: QuickEntryFields): ExpenseFormState {
  const next = { ...state };
  if (result.amount !== undefined) next.amount = result.amount;
  if (result.description !== undefined) next.description = result.description;
  if (result.categoryId !== undefined) {
    next.categoryId = result.categoryId;
    next.subcategoryId = result.subcategoryId ?? null;
  }
  if (result.accountId !== undefined) next.accountId = result.accountId;
  if (result.paymentMethodId !== undefined) next.paymentMethodId = result.paymentMethodId;
  if (result.date !== undefined) next.date = result.date;
  if (result.time !== undefined) next.time = result.time;
  if (result.note !== undefined) next.note = result.note;
  return next;
}

/** Cambia la cuenta y, si la cuenta tiene un método por defecto activo, también el método. */
export function selectAccount(state: ExpenseFormState, accountId: ID, catalogs: Catalogs): ExpenseFormState {
  const account = catalogs.accounts.find((a) => a.id === accountId);
  const method = catalogs.paymentMethods.find((m) => m.id === account?.defaultPaymentMethodId && !m.archived);
  return { ...state, accountId, paymentMethodId: method?.id ?? state.paymentMethodId };
}

export function toExpenseInput(state: ExpenseFormState): ExpenseInput {
  return { ...state, amount: state.amount ?? 0 };
}

/** Opciones visibles: las activas más la seleccionada actualmente aunque esté archivada. */
export function visibleOptions<T extends { id: ID; archived: boolean }>(items: readonly T[], selected: ID | null): T[] {
  return items.filter((i) => !i.archived || i.id === selected);
}
