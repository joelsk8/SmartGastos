import { BUDGET_PERIOD_LABELS, type BudgetStatus } from '../../domain/budgets';
import { formatCOP } from '../../domain/money';
import type { Category } from '../../domain/types';

export function budgetName(status: BudgetStatus, category: (id: string) => Category): { icon: string; name: string } {
  if (status.budget.categoryId === null) return { icon: 'piggy-bank', name: 'Total general' };
  const c = category(status.budget.categoryId);
  return { icon: c.icon, name: c.name };
}

/** Mensaje del aviso que se muestra al registrar un gasto que compromete un presupuesto. */
export function budgetAlertMessage(status: BudgetStatus, category: (id: string) => Category): string {
  const { name } = budgetName(status, category);
  const period = BUDGET_PERIOD_LABELS[status.budget.period].toLowerCase();
  if (status.level === 'over') {
    return `Presupuesto ${period} de ${name} superado por ${formatCOP(-status.remaining)}`;
  }
  return `Presupuesto ${period} de ${name} al ${Math.round(status.ratio * 100)}%`;
}
