import { useCallback, useRef } from 'react';
import { formatShortDate } from '../domain/dates';
import { errorMessage } from '../domain/errors';
import type { RecurringExpense } from '../domain/types';
import { useApp } from './AppContext';

/** Registrar u omitir la ocurrencia pendiente de un gasto recurrente. */
export function useRecurringActions() {
  const { repos, refresh, notify, confirm } = useApp();
  /** Evita registrar dos veces con un doble toque mientras se guarda. */
  const busy = useRef(new Set<string>());

  const register = useCallback(
    async (recurring: RecurringExpense): Promise<boolean> => {
      if (busy.current.has(recurring.id)) return false;
      busy.current.add(recurring.id);
      try {
        await repos.recurring.register(recurring.id, recurring.nextDate);
        await refresh();
        notify(`“${recurring.description}” registrado (${formatShortDate(recurring.nextDate)})`);
        return true;
      } catch (error) {
        await refresh();
        notify(errorMessage(error), 'error');
        return false;
      } finally {
        busy.current.delete(recurring.id);
      }
    },
    [repos, refresh, notify],
  );

  const skip = useCallback(
    async (recurring: RecurringExpense): Promise<boolean> => {
      const ok = await confirm({
        title: 'Omitir este pago',
        message: `¿Omitir “${recurring.description}” del ${formatShortDate(recurring.nextDate)}? No se registrará ningún gasto y pasará a la siguiente fecha.`,
        confirmLabel: 'Omitir',
      });
      if (!ok) return false;
      try {
        await repos.recurring.skip(recurring.id, recurring.nextDate);
        await refresh();
        notify('Pago omitido');
        return true;
      } catch (error) {
        await refresh();
        notify(errorMessage(error), 'error');
        return false;
      }
    },
    [repos, refresh, notify, confirm],
  );

  return { register, skip };
}
