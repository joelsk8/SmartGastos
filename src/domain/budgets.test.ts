import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { activeBudgetStatuses, budgetAlerts, budgetLevel, budgetRange, computeBudgetStatus, validateBudget } from './budgets';
import type { Budget } from './types';

const NOW = '2026-01-01T00:00:00.000Z';
function budget(overrides: Partial<Budget> = {}): Budget {
  return { id: 'b1', categoryId: 'cat-alimentacion', amount: 100000, period: 'month', active: true, createdAt: NOW, updatedAt: NOW, ...overrides };
}

const TODAY = '2026-12-10';

describe('budgetRange', () => {
  it('usa el período calendario actual', () => {
    expect(budgetRange('month', TODAY)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(budgetRange('week', TODAY)).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    expect(budgetRange('year', TODAY)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  });
});

describe('computeBudgetStatus', () => {
  const expenses = [
    makeExpense({ amount: 50000, date: '2026-12-02' }),
    makeExpense({ amount: 30000, date: '2026-12-09' }),
    makeExpense({ amount: 99999, date: '2026-11-30' }), // otro mes
    makeExpense({ amount: 70000, date: '2026-12-05', categoryId: 'cat-transporte', subcategoryId: null }),
  ];

  it('suma solo la categoría y el período', () => {
    const status = computeBudgetStatus(budget(), expenses, TODAY);
    expect(status).toMatchObject({ spent: 80000, remaining: 20000, level: 'warning', daysLeft: 21 });
    expect(status.ratio).toBeCloseTo(0.8);
    expect(status.projected).toBe(248000); // 80.000 / 10 días × 31
  });

  it('presupuesto general incluye todas las categorías', () => {
    const status = computeBudgetStatus(budget({ categoryId: null, amount: 120000 }), expenses, TODAY);
    expect(status).toMatchObject({ spent: 150000, remaining: -30000, level: 'over' });
  });

  it('niveles', () => {
    expect(budgetLevel(0.5)).toBe('ok');
    expect(budgetLevel(0.8)).toBe('warning');
    expect(budgetLevel(1)).toBe('over');
  });

  it('activeBudgetStatuses excluye inactivos y ordena por riesgo', () => {
    const list = activeBudgetStatuses(
      [budget({ id: 'ok', amount: 1_000_000 }), budget({ id: 'over', categoryId: null, amount: 1000 }), budget({ id: 'off', active: false, amount: 1 })],
      expenses,
      TODAY,
    );
    expect(list.map((s) => s.budget.id)).toEqual(['over', 'ok']);
  });
});

describe('budgetAlerts', () => {
  it('avisa solo cuando el nivel empeora', () => {
    const before = [makeExpense({ amount: 70000, date: TODAY })];
    const toWarning = [...before, makeExpense({ amount: 15000, date: TODAY })];
    const toOver = [...toWarning, makeExpense({ amount: 20000, date: TODAY })];
    expect(budgetAlerts([budget()], before, toWarning, TODAY).map((s) => s.level)).toEqual(['warning']);
    expect(budgetAlerts([budget()], toWarning, toOver, TODAY).map((s) => s.level)).toEqual(['over']);
    expect(budgetAlerts([budget()], toWarning, toWarning, TODAY)).toEqual([]);
    expect(budgetAlerts([budget({ active: false })], before, toOver, TODAY)).toEqual([]);
  });
});

describe('validateBudget', () => {
  const { categories } = seedCatalogs();
  const input = { categoryId: 'cat-alimentacion', amount: 500000, period: 'month' as const, active: true };

  it('acepta un presupuesto válido y uno general', () => {
    expect(validateBudget(input, categories, [])).toEqual({});
    expect(validateBudget({ ...input, categoryId: null }, categories, [])).toEqual({});
  });

  it('valida valor, período y categoría', () => {
    expect(validateBudget({ ...input, amount: 0 }, categories, []).amount).toBeDefined();
    expect(validateBudget({ ...input, amount: 1.5 }, categories, []).amount).toBeDefined();
    expect(validateBudget({ ...input, period: 'day' as never }, categories, []).period).toBeDefined();
    expect(validateBudget({ ...input, categoryId: 'nope' }, categories, []).categoryId).toBeDefined();
  });

  it('un solo presupuesto por categoría y período', () => {
    const existing = [budget({ id: 'x', categoryId: 'cat-alimentacion', period: 'month' })];
    expect(validateBudget(input, categories, existing).categoryId).toMatch(/Ya existe/);
    expect(validateBudget(input, categories, existing, 'x')).toEqual({});
    expect(validateBudget({ ...input, period: 'week' }, categories, existing)).toEqual({});
  });
});
