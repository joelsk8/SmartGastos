import { addDays, comparisonRanges, daysInRange, elapsedDays, isInRange, weekdayIndex, type ComparisonRanges } from './dates';
import { normalizeText } from './text';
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
  averagePerExpense: number;
  max: Expense | null;
  byCategory: GroupTotal[];
  topCategory: GroupTotal | null;
  series: SeriesPoint[];
  granularity: Granularity;
}

/** Rangos de hasta este número de días se muestran por día; los mayores, por mes. */
export const DAILY_SERIES_MAX_DAYS = 62;

/** Id de grupo usado para gastos sin subcategoría. */
export const NO_SUBCATEGORY = '';

const sum = (expenses: readonly Expense[]) => expenses.reduce((acc, e) => acc + e.amount, 0);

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
  const total = sum(inRange);
  const max = inRange.reduce<Expense | null>((best, e) => (!best || e.amount > best.amount ? e : best), null);
  const byCategory = groupTotals(inRange, (e) => e.categoryId);
  const { series, granularity } = buildSeries(inRange, range);
  return {
    total,
    count: inRange.length,
    dailyAverage: Math.round(total / elapsedDays(range, today)),
    averagePerExpense: inRange.length ? Math.round(total / inRange.length) : 0,
    max,
    byCategory,
    topCategory: byCategory[0] ?? null,
    series,
    granularity,
  };
}

/** Variación relativa; `null` si no hay base para comparar. */
export function relativeChange(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

export interface Comparison {
  ranges: ComparisonRanges;
  current: number;
  previous: number;
  /** (actual − anterior) / anterior; null si el período anterior no tiene gastos. */
  change: number | null;
  /** Total estimado al cierre si el período está en curso; null si ya terminó. */
  projected: number | null;
}

/** Compara el período con el anterior equivalente (misma porción si está en curso). */
export function comparePeriods(expenses: readonly Expense[], range: DateRange, today: ISODate): Comparison {
  const ranges = comparisonRanges(range, today);
  const current = sum(expensesInRange(expenses, ranges.current));
  const previous = sum(expensesInRange(expenses, ranges.previous));
  const projected = ranges.partial ? Math.round((current / daysInRange(ranges.current)) * daysInRange(range)) : null;
  return { ranges, current, previous, change: relativeChange(current, previous), projected };
}

export interface CategoryAnalysis extends GroupTotal {
  previous: number;
  change: number | null;
  subcategories: GroupTotal[];
}

export interface WeekdayTotal {
  weekday: number;
  total: number;
  count: number;
}

export interface FrequentExpense {
  /** Descripción representativa (la más reciente). */
  description: string;
  count: number;
  total: number;
}

export interface PeriodAnalysis {
  stats: PeriodStats;
  comparison: Comparison;
  categories: CategoryAnalysis[];
  accounts: GroupTotal[];
  paymentMethods: GroupTotal[];
  weekdays: WeekdayTotal[];
  topExpenses: Expense[];
  frequent: FrequentExpense[];
}

export function weekdayTotals(expenses: readonly Expense[]): WeekdayTotal[] {
  const totals = Array.from({ length: 7 }, (_, weekday) => ({ weekday, total: 0, count: 0 }));
  for (const e of expenses) {
    const slot = totals[weekdayIndex(e.date)];
    if (slot) {
      slot.total += e.amount;
      slot.count += 1;
    }
  }
  return totals;
}

export function topExpenses(expenses: readonly Expense[], limit: number): Expense[] {
  return [...expenses].sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date)).slice(0, limit);
}

/** Descripciones que más se repiten (sin importar mayúsculas ni tildes). Solo las que aparecen 2+ veces. */
export function frequentExpenses(expenses: readonly Expense[], limit: number): FrequentExpense[] {
  const map = new Map<string, FrequentExpense & { latest: string }>();
  for (const e of expenses) {
    const key = normalizeText(e.description);
    const moment = `${e.date}T${e.time}`;
    const entry = map.get(key);
    if (!entry) {
      map.set(key, { description: e.description, count: 1, total: e.amount, latest: moment });
    } else {
      entry.count += 1;
      entry.total += e.amount;
      if (moment > entry.latest) {
        entry.latest = moment;
        entry.description = e.description;
      }
    }
  }
  return [...map.values()]
    .filter((f) => f.count > 1)
    .sort((a, b) => b.count - a.count || b.total - a.total)
    .slice(0, limit)
    .map(({ description, count, total }) => ({ description, count, total }));
}

/** Análisis completo de un período: base de las pantallas Inicio y Análisis. */
export function analyzePeriod(expenses: readonly Expense[], range: DateRange, today: ISODate): PeriodAnalysis {
  const inRange = expensesInRange(expenses, range);
  const stats = computePeriodStats(inRange, range, today);
  const comparison = comparePeriods(expenses, range, today);
  const previousByCategory = new Map(
    groupTotals(expensesInRange(expenses, comparison.ranges.previous), (e) => e.categoryId).map((g) => [g.id, g.total]),
  );

  const categories = stats.byCategory.map((g) => {
    const previous = previousByCategory.get(g.id) ?? 0;
    const own = inRange.filter((e) => e.categoryId === g.id);
    return {
      ...g,
      previous,
      change: relativeChange(g.total, previous),
      subcategories: groupTotals(own, (e) => e.subcategoryId ?? NO_SUBCATEGORY),
    };
  });

  return {
    stats,
    comparison,
    categories,
    accounts: groupTotals(inRange, (e) => e.accountId),
    paymentMethods: groupTotals(inRange, (e) => e.paymentMethodId),
    weekdays: weekdayTotals(inRange),
    topExpenses: topExpenses(inRange, 5),
    frequent: frequentExpenses(inRange, 5),
  };
}
