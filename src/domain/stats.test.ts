import { describe, expect, it } from 'vitest';
import { makeExpense } from '../test/fixtures';
import { buildSeries, computePeriodStats, groupTotals } from './stats';

const DECEMBER = { start: '2026-12-01', end: '2026-12-31' };

describe('computePeriodStats', () => {
  const expenses = [
    makeExpense({ amount: 10000, date: '2026-12-01', categoryId: 'cat-alimentacion' }),
    makeExpense({ amount: 50000, date: '2026-12-05', categoryId: 'cat-transporte', description: 'Gasolina' }),
    makeExpense({ amount: 20000, date: '2026-12-05', categoryId: 'cat-alimentacion' }),
    makeExpense({ amount: 99999, date: '2026-11-30', categoryId: 'cat-hogar' }), // fuera del rango
  ];

  it('calcula total, cantidad, máximo y promedio diario', () => {
    const stats = computePeriodStats(expenses, DECEMBER, '2026-12-10');
    expect(stats.total).toBe(80000);
    expect(stats.count).toBe(3);
    expect(stats.max?.description).toBe('Gasolina');
    expect(stats.dailyAverage).toBe(8000); // 80.000 / 10 días transcurridos
  });

  it('identifica la categoría con mayor gasto y la distribución', () => {
    const stats = computePeriodStats(expenses, DECEMBER, '2026-12-10');
    expect(stats.topCategory?.id).toBe('cat-transporte');
    expect(stats.byCategory.map((g) => [g.id, g.total, g.count])).toEqual([
      ['cat-transporte', 50000, 1],
      ['cat-alimentacion', 30000, 2],
    ]);
    expect(stats.byCategory[0]?.share).toBeCloseTo(0.625);
  });

  it('maneja períodos sin gastos', () => {
    const stats = computePeriodStats([], DECEMBER, '2026-12-10');
    expect(stats).toMatchObject({ total: 0, count: 0, dailyAverage: 0, max: null, topCategory: null });
    expect(stats.series).toHaveLength(31);
  });
});

describe('buildSeries', () => {
  it('agrupa por día en rangos cortos, incluyendo días en cero', () => {
    const { series, granularity } = buildSeries(
      [makeExpense({ amount: 5000, date: '2026-12-02' }), makeExpense({ amount: 7000, date: '2026-12-02' })],
      { start: '2026-12-01', end: '2026-12-03' },
    );
    expect(granularity).toBe('day');
    expect(series).toEqual([
      { key: '2026-12-01', total: 0 },
      { key: '2026-12-02', total: 12000 },
      { key: '2026-12-03', total: 0 },
    ]);
  });

  it('agrupa por mes en rangos largos', () => {
    const { series, granularity } = buildSeries(
      [makeExpense({ amount: 1000, date: '2026-01-15' }), makeExpense({ amount: 2000, date: '2026-12-01' })],
      { start: '2026-01-01', end: '2026-12-31' },
    );
    expect(granularity).toBe('month');
    expect(series).toHaveLength(12);
    expect(series[0]).toEqual({ key: '2026-01', total: 1000 });
    expect(series[11]).toEqual({ key: '2026-12', total: 2000 });
  });

  it('cruza años en la serie mensual', () => {
    const { series } = buildSeries([], { start: '2025-11-15', end: '2026-02-10' });
    expect(series.map((p) => p.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('groupTotals', () => {
  it('agrupa por cualquier clave', () => {
    const groups = groupTotals(
      [makeExpense({ accountId: 'a', amount: 1 }), makeExpense({ accountId: 'b', amount: 5 }), makeExpense({ accountId: 'a', amount: 2 })],
      (e) => e.accountId,
    );
    expect(groups.map((g) => [g.id, g.total])).toEqual([
      ['b', 5],
      ['a', 3],
    ]);
  });
});
