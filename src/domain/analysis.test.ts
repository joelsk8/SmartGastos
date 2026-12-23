import { describe, expect, it } from 'vitest';
import { makeExpense } from '../test/fixtures';
import { comparisonRanges, previousRange, weekdayIndex } from './dates';
import { analyzePeriod, comparePeriods, frequentExpenses, NO_SUBCATEGORY, relativeChange, topExpenses, weekdayTotals } from './stats';

describe('previousRange', () => {
  it('meses completos → mes anterior completo (aunque tengan distinta longitud)', () => {
    expect(previousRange({ start: '2026-03-01', end: '2026-03-31' })).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(previousRange({ start: '2026-01-01', end: '2026-01-31' })).toEqual({ start: '2025-12-01', end: '2025-12-31' });
  });

  it('año completo → año anterior', () => {
    expect(previousRange({ start: '2026-01-01', end: '2026-12-31' })).toEqual({ start: '2025-01-01', end: '2025-12-31' });
  });

  it('otros rangos → mismos días inmediatamente antes', () => {
    expect(previousRange({ start: '2026-12-21', end: '2026-12-27' })).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(previousRange({ start: '2026-12-23', end: '2026-12-23' })).toEqual({ start: '2026-12-22', end: '2026-12-22' });
  });
});

describe('comparisonRanges', () => {
  it('período en curso: compara la misma porción', () => {
    expect(comparisonRanges({ start: '2026-12-01', end: '2026-12-31' }, '2026-12-23')).toEqual({
      current: { start: '2026-12-01', end: '2026-12-23' },
      previous: { start: '2026-11-01', end: '2026-11-23' },
      partial: true,
    });
  });

  it('no se pasa del final del período anterior (31 mar vs feb)', () => {
    expect(comparisonRanges({ start: '2026-03-01', end: '2026-03-31' }, '2026-03-30').previous).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
  });

  it('período cerrado: compara completo', () => {
    const result = comparisonRanges({ start: '2026-11-01', end: '2026-11-30' }, '2026-12-23');
    expect(result.partial).toBe(false);
    expect(result.previous).toEqual({ start: '2026-10-01', end: '2026-10-31' });
  });
});

describe('comparePeriods', () => {
  const expenses = [
    makeExpense({ amount: 100000, date: '2026-12-05' }),
    makeExpense({ amount: 50000, date: '2026-11-10' }),
    makeExpense({ amount: 999999, date: '2026-11-28' }), // fuera de la porción comparable (1–10 nov)
  ];

  it('calcula variación y proyección del período en curso', () => {
    const result = comparePeriods(expenses, { start: '2026-12-01', end: '2026-12-31' }, '2026-12-10');
    expect(result.current).toBe(100000);
    expect(result.previous).toBe(50000);
    expect(result.change).toBe(1);
    expect(result.projected).toBe(310000); // 100.000 / 10 días × 31
  });

  it('sin datos previos no hay variación', () => {
    expect(comparePeriods([], { start: '2026-12-01', end: '2026-12-31' }, '2026-12-10').change).toBeNull();
    expect(relativeChange(10, 0)).toBeNull();
  });

  it('período cerrado sin proyección', () => {
    expect(comparePeriods(expenses, { start: '2026-11-01', end: '2026-11-30' }, '2026-12-10').projected).toBeNull();
  });
});

describe('analyzePeriod', () => {
  const range = { start: '2026-12-01', end: '2026-12-31' };
  const expenses = [
    makeExpense({ amount: 18000, date: '2026-12-01', description: 'Almuerzo', subcategoryId: 'cat-alimentacion--almuerzo' }),
    makeExpense({ amount: 20000, date: '2026-12-02', description: 'almuerzo', subcategoryId: 'cat-alimentacion--almuerzo' }),
    makeExpense({ amount: 12000, date: '2026-12-03', description: 'Pan', subcategoryId: null }),
    makeExpense({ amount: 90000, date: '2026-12-07', description: 'Gasolina', categoryId: 'cat-transporte', subcategoryId: 'cat-transporte--gasolina', accountId: 'acc-efectivo', paymentMethodId: 'pm-efectivo' }),
    makeExpense({ amount: 40000, date: '2026-11-02', description: 'Mercado' }),
  ];
  const analysis = analyzePeriod(expenses, range, '2026-12-31');

  it('ranking de categorías con variación y subcategorías', () => {
    expect(analysis.categories.map((c) => [c.id, c.total, c.previous])).toEqual([
      ['cat-transporte', 90000, 0],
      ['cat-alimentacion', 50000, 40000],
    ]);
    expect(analysis.categories[0]?.change).toBeNull();
    expect(analysis.categories[1]?.change).toBeCloseTo(0.25);
    expect(analysis.categories[1]?.subcategories.map((s) => [s.id, s.total])).toEqual([
      ['cat-alimentacion--almuerzo', 38000],
      [NO_SUBCATEGORY, 12000],
    ]);
  });

  it('totales por cuenta y método suman el total', () => {
    const sum = (list: Array<{ total: number }>) => list.reduce((s, g) => s + g.total, 0);
    expect(sum(analysis.accounts)).toBe(analysis.stats.total);
    expect(sum(analysis.paymentMethods)).toBe(analysis.stats.total);
    expect(analysis.accounts[0]).toMatchObject({ id: 'acc-efectivo', total: 90000 });
  });

  it('promedio por gasto', () => {
    expect(analysis.stats.averagePerExpense).toBe(35000);
  });

  it('rankings de gastos', () => {
    expect(analysis.topExpenses.map((e) => e.amount)).toEqual([90000, 20000, 18000, 12000]);
    expect(analysis.frequent).toEqual([{ description: 'almuerzo', count: 2, total: 38000 }]);
  });
});

describe('utilidades de ranking', () => {
  it('weekdayTotals agrupa de lunes a domingo', () => {
    expect(weekdayIndex('2026-12-21')).toBe(0); // lunes
    expect(weekdayIndex('2026-12-27')).toBe(6); // domingo
    const totals = weekdayTotals([makeExpense({ amount: 5, date: '2026-12-21' }), makeExpense({ amount: 7, date: '2026-12-28' })]);
    expect(totals[0]).toEqual({ weekday: 0, total: 12, count: 2 });
    expect(totals).toHaveLength(7);
  });

  it('topExpenses limita y ordena', () => {
    expect(topExpenses([makeExpense({ amount: 1 }), makeExpense({ amount: 3 }), makeExpense({ amount: 2 })], 2).map((e) => e.amount)).toEqual([3, 2]);
  });

  it('frequentExpenses ignora los que aparecen una sola vez', () => {
    expect(frequentExpenses([makeExpense({ description: 'Único' })], 5)).toEqual([]);
  });
});
