import { useCallback } from 'react';
import { budgetAlerts } from '../domain/budgets';
import { errorMessage } from '../domain/errors';
import type { Expense, ExpenseInput } from '../domain/types';
import { budgetAlertMessage } from '../ui/budgets/budgetText';
import { useApp } from './AppContext';
import { useLookups } from './useLookups';

/**
 * Operaciones de gasto con sus efectos de interfaz: recordar cuenta/método,
 * avisar si un presupuesto se compromete y ofrecer "Deshacer".
 */
export function useExpenseActions() {
  const { repos, data, refresh, notify, confirm, today } = useApp();
  const lookups = useLookups();

  const warnBudgets = useCallback(
    (saved: Expense, replacedId: string | null) => {
      const after = [...data.expenses.filter((e) => e.id !== replacedId), saved];
      const alerts = budgetAlerts(data.budgets, data.expenses, after, today);
      const first = alerts[0];
      if (first) notify(budgetAlertMessage(first, lookups.category), first.level === 'over' ? 'error' : 'warning');
    },
    [data.expenses, data.budgets, today, notify, lookups],
  );

  /** Crea o actualiza; lanza ValidationError para que el formulario muestre los campos. */
  const saveExpense = useCallback(
    async (input: ExpenseInput, editing: Expense | null, options: { undo?: boolean } = {}): Promise<Expense> => {
      const saved = editing ? await repos.expenses.update(editing.id, input) : await repos.expenses.create(input);
      await repos.settings.setLastUsed({ accountId: saved.accountId, paymentMethodId: saved.paymentMethodId });
      await refresh();
      const undo = options.undo && !editing
        ? {
            label: 'Deshacer',
            run: async () => {
              try {
                await repos.expenses.remove(saved.id);
                await refresh();
                notify('Registro deshecho');
              } catch (error) {
                notify(errorMessage(error), 'error');
              }
            },
          }
        : undefined;
      notify(editing ? 'Gasto actualizado' : 'Gasto guardado', 'success', undo);
      warnBudgets(saved, editing?.id ?? null);
      return saved;
    },
    [repos, refresh, notify, warnBudgets],
  );

  /** Pide confirmación, elimina y ofrece restaurar. Devuelve true si se eliminó. */
  const deleteExpense = useCallback(
    async (expense: Expense): Promise<boolean> => {
      const ok = await confirm({
        title: 'Eliminar gasto',
        message: `¿Eliminar "${expense.description}"? Podrás deshacerlo durante unos segundos.`,
        confirmLabel: 'Eliminar',
        danger: true,
      });
      if (!ok) return false;
      try {
        await repos.expenses.remove(expense.id);
        await refresh();
        notify('Gasto eliminado', 'success', {
          label: 'Deshacer',
          run: async () => {
            try {
              await repos.expenses.restore(expense);
              await refresh();
              notify('Gasto restaurado');
            } catch (error) {
              notify(errorMessage(error), 'error');
            }
          },
        });
        return true;
      } catch (error) {
        notify(errorMessage(error), 'error');
        return false;
      }
    },
    [repos, refresh, notify, confirm],
  );

  return { saveExpense, deleteExpense };
}
