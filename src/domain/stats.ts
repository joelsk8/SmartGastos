import { addDays, daysInRange, elapsedDays, isInRange } from './dates';
import type { DateRange, Expense, ID, ISODate } from './types';

export interface GroupTotal {
  id: ID;
  total: number;
  count: number;
  /** Proporción sobre el total (0–1). */
  share: number;
}

export interface SeriesPoint {
  /** `YYYY-MM-DD` (diario) o `YYYY-MM` (mensual). */
  key: string;
  total: number;
}

export type Granularity = 'day' | 'month';

export interface PeriodStats {
  total: number;
  count: number;
  dailyAverage: number;
  max: Expense | null;
  byCategory: GroupTotal[];
  topCategory: GroupTotal | null;
  series: SeriesPoint[];
  granularity: Granularity;
}

/** Rangos de hasta este número de días se muestran por día; los mayores, por mes. */
export const DAILY_SERIES_MAX_DAYS = 62;

export function expensesInRange(expenses: readonly Expense[], range: DateRange): Expense[] {
  return expenses.filter((e) => isInRange(e.date, range));
}

/** Agrupa y suma gastos por una clave; ordenado de mayor a menor total. */
export function groupTotals(expenses: readonly Expense[], keyOf: (e: Expense) => ID): GroupTotal[] {
  const map = new Map<ID, { total: number; count: number }>();
  let grand = 0;
  for (const e of expenses) {
    const key = keyOf(e);
    const entry = map.get(key) ?? { total: 0, count: 0 };
    entry.total += e.amount;
    entry.count += 1;
    map.set(key, entry);
    grand += e.amount;
  }
  return [...map.entries()]
    .map(([id, v]) => ({ id, ...v, share: grand > 0 ? v.total / grand : 0 }))
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
}

export function buildSeries(expenses: readonly Expense[], range: DateRange): { series: SeriesPoint[]; granularity: Granularity } {
  const granularity: Granularity = daysInRange(range) <= DAILY_SERIES_MAX_DAYS ? 'day' : 'month';
  const keyOf = (date: ISODate) => (granularity === 'day' ? date : date.slice(0, 7));

  const buckets = new Map<string, number>();
  if (granularity === 'day') {
    for (let d = range.start; d <= range.end; d = addDays(d, 1)) buckets.set(d, 0);
  } else {
    let [y = 0, m = 1] = range.start.split('-').map(Number);
    const endKey = range.end.slice(0, 7);
    for (;;) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (key > endKey) break;
      buckets.set(key, 0);
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  }
  for (const e of expenses) {
    const key = keyOf(e.date);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + e.amount);
  }
  return { series: [...buckets].map(([key, total]) => ({ key, total })), granularity };
}

/** Indicadores del período. `expenses` puede contener gastos fuera del rango. */
export function computePeriodStats(expenses: readonly Expense[], range: DateRange, today: ISODate): PeriodStats {
  const inRange = expensesInRange(expenses, range);
  const total = inRange.reduce((sum, e) => sum + e.amount, 0);
  const max = inRange.reduce<Expense | null>((best, e) => (!best || e.amount > best.amount ? e : best), null);
  const byCategory = groupTotals(inRange, (e) => e.categoryId);
  const { series, granularity } = buildSeries(inRange, range);
  return {
    total,
    count: inRange.length,
    dailyAverage: Math.round(total / elapsedDays(range, today)),
    max,
    byCategory,
    topCategory: byCategory[0] ?? null,
    series,
    granularity,
  };
}
