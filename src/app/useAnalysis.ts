import { useMemo } from 'react';
import { activeBudgetStatuses } from '../domain/budgets';
import { analyzePeriod, type GroupTotal } from '../domain/stats';
import { accentFor } from '../ui/components/accent';
import { useApp } from './AppContext';
import { useLookups } from './useLookups';

/** Análisis del período seleccionado (memorizado; la lógica vive en domain/stats). */
export function usePeriodAnalysis() {
  const { data, range, today } = useApp();
  return useMemo(() => analyzePeriod(data.expenses, range, today), [data.expenses, range, today]);
}

/** Estado de los presupuestos activos en su período actual. */
export function useBudgetStatuses() {
  const { data, today } = useApp();
  return useMemo(() => activeBudgetStatuses(data.budgets, data.expenses, today), [data.budgets, data.expenses, today]);
}

export interface BreakdownRow {
  id: string;
  label: string;
  icon: string;
  color: string;
  value: number;
  count: number;
  share: number;
}

/** Convierte totales agrupados en filas listas para mostrar (categorías, cuentas, métodos). */
export function useBreakdownRows() {
  const lookups = useLookups();
  return useMemo(
    () => ({
      categories: (groups: GroupTotal[]): BreakdownRow[] =>
        groups.map((g) => {
          const c = lookups.category(g.id);
          return { id: g.id, label: c.name, icon: c.icon, color: c.color, value: g.total, count: g.count, share: g.share };
        }),
      accounts: (groups: GroupTotal[]): BreakdownRow[] =>
        groups.map((g) => {
          const a = lookups.account(g.id);
          return { id: g.id, label: a?.name ?? 'Eliminada', icon: a?.icon ?? 'help', color: accentFor(g.id), value: g.total, count: g.count, share: g.share };
        }),
      paymentMethods: (groups: GroupTotal[]): BreakdownRow[] =>
        groups.map((g) => {
          const m = lookups.paymentMethod(g.id);
          return { id: g.id, label: m?.name ?? 'Eliminado', icon: m?.icon ?? 'help', color: accentFor(g.id), value: g.total, count: g.count, share: g.share };
        }),
    }),
    [lookups],
  );
}
