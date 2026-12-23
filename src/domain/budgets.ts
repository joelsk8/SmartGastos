import { daysInRange, diffDays, elapsedDays, isInRange, parseISODate, resolvePeriod } from './dates';
import type { FieldErrors } from './errors';
import { MAX_AMOUNT } from './money';
import type { Budget, BudgetInput, BudgetPeriod, Category, DateRange, Expense, ISODate } from './types';

/** A partir de este porcentaje de uso el presupuesto se muestra en alerta. */
export const BUDGET_WARNING_RATIO = 0.8;

export const BUDGET_PERIODS: BudgetPeriod[] = ['week', 'month', 'year'];

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = {
  week: 'Semanal',
  month: 'Mensual',
  year: 'Anual',
};

export type BudgetLevel = 'ok' | 'warning' | 'over';

export interface BudgetStatus {
  budget: Budget;
  range: DateRange;
  spent: number;
  /** Positivo si queda saldo; negativo si se superó. */
  remaining: number;
  /** gastado / límite (puede superar 1). */
  ratio: number;
  level: BudgetLevel;
  /** Gasto estimado al cierre del período al ritmo actual. */
  projected: number;
  daysLeft: number;
}

/** Período calendario actual del presupuesto (semana lun–dom, mes o año). */
export function budgetRange(period: BudgetPeriod, today: ISODate): DateRange {
  return resolvePeriod({ preset: period }, parseISODate(today));
}

export function budgetLevel(ratio: number): BudgetLevel {
  if (ratio >= 1) return 'over';
  if (ratio >= BUDGET_WARNING_RATIO) return 'warning';
  return 'ok';
}

export function computeBudgetStatus(budget: Budget, expenses: readonly Expense[], today: ISODate): BudgetStatus {
  const range = budgetRange(budget.period, today);
  const spent = expenses
    .filter((e) => isInRange(e.date, range) && (budget.categoryId === null || e.categoryId === budget.categoryId))
    .reduce((acc, e) => acc + e.amount, 0);
  const ratio = spent / budget.amount;
  const elapsed = elapsedDays(range, today);
  return {
    budget,
    range,
    spent,
    remaining: budget.amount - spent,
    ratio,
    level: budgetLevel(ratio),
    projected: Math.round((spent / elapsed) * daysInRange(range)),
    daysLeft: Math.max(diffDays(today, range.end), 0),
  };
}

const LEVEL_ORDER: Record<BudgetLevel, number> = { over: 0, warning: 1, ok: 2 };

/** Estado de los presupuestos activos, primero los más comprometidos. */
export function activeBudgetStatuses(budgets: readonly Budget[], expenses: readonly Expense[], today: ISODate): BudgetStatus[] {
  return budgets
    .filter((b) => b.active)
    .map((b) => computeBudgetStatus(b, expenses, today))
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.ratio - a.ratio);
}

/**
 * Presupuestos que cambiaron a un nivel más grave después de registrar o
 * editar un gasto (para avisar al usuario en el momento).
 */
export function budgetAlerts(
  budgets: readonly Budget[],
  before: readonly Expense[],
  after: readonly Expense[],
  today: ISODate,
): BudgetStatus[] {
  return budgets
    .filter((b) => b.active)
    .map((b) => ({ previous: computeBudgetStatus(b, before, today), next: computeBudgetStatus(b, after, today) }))
    .filter(({ previous, next }) => LEVEL_ORDER[next.level] < LEVEL_ORDER[previous.level])
    .map(({ next }) => next);
}

/** Valida un presupuesto: valor, período, categoría existente y un solo presupuesto por categoría y período. */
export function validateBudget(
  input: BudgetInput,
  categories: readonly Category[],
  existing: readonly Budget[],
  selfId: string | null = null,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!Number.isInteger(input.amount) || input.amount <= 0) errors.amount = 'Ingresa un valor mayor a cero';
  else if (input.amount > MAX_AMOUNT) errors.amount = 'El valor es demasiado alto';
  if (!BUDGET_PERIODS.includes(input.period)) errors.period = 'Período inválido';
  if (input.categoryId !== null && !categories.some((c) => c.id === input.categoryId)) {
    errors.categoryId = 'La categoría no existe';
  }
  if (
    !errors.categoryId &&
    existing.some((b) => b.id !== selfId && b.categoryId === input.categoryId && b.period === input.period)
  ) {
    errors.categoryId = 'Ya existe un presupuesto para esa categoría y período';
  }
  return errors;
}
