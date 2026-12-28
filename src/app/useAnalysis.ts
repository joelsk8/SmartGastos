import { useMemo } from 'react';
import { activeBudgetStatuses } from '../domain/budgets';
import { buildAlerts, buildInsights, type InsightInput } from '../domain/insights';
import { balanceSeries, computePosition, debtChange } from '../domain/ledger';
import { isInRange } from '../domain/dates';
import { analyzePeriod, type GroupTotal, type PeriodAnalysis } from '../domain/stats';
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

/** Disponible, deudas y por cobrar a hoy (no dependen del período seleccionado). */
export function usePosition() {
  const { data, today } = useApp();
  return useMemo(() => computePosition(data.accounts, data, today), [data, today]);
}

/** Ingresos del período y evolución del dinero disponible. */
export function usePeriodMoney(analysis: PeriodAnalysis) {
  const { data, range, today } = useApp();
  return useMemo(() => {
    const income = data.incomes.filter((i) => isInRange(i.date, range)).reduce((sum, i) => sum + i.amount, 0);
    const { series, granularity, total } = analysis.stats;
    return {
      income,
      net: income - total,
      balance: balanceSeries(data.accounts, data, series.map((p) => p.key), granularity, today),
    };
  }, [data, range, today, analysis]);
}

/** Frases y avisos del SmartResumen (reglas locales en domain/insights). */
export function useSmartSummary(analysis: PeriodAnalysis, income: number) {
  const { data, period, range, today } = useApp();
  const lookups = useLookups();
  const position = usePosition();
  const budgets = useBudgetStatuses();
  return useMemo(() => {
    const input: InsightInput = {
      preset: period.preset,
      analysis,
      income,
      position,
      debtChange: debtChange(data.accounts, data, range),
      budgets,
      categoryName: (id) => lookups.category(id).name,
      today,
    };
    return { alerts: buildAlerts(input), insights: buildInsights(input) };
  }, [data, period, range, today, lookups, position, budgets, analysis, income]);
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
