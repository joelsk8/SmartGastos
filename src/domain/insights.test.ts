import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { activeBudgetStatuses } from './budgets';
import { buildAlerts, buildInsights, type InsightInput } from './insights';
import { computePosition, debtChange } from './ledger';
import { analyzePeriod } from './stats';
import type { Budget, Expense, MoneyRecords } from './types';

const NOW = '2026-12-01T00:00:00.000Z';
const TODAY = '2026-12-10';
const RANGE = { start: '2026-12-01', end: '2026-12-31' };

function input(expenses: Expense[], options: { budget?: number; money?: Partial<MoneyRecords>; nuDueDay?: number; nequi?: number; income?: number } = {}): InsightInput {
  const catalogs = seedCatalogs();
  const accounts = catalogs.accounts.map((a) =>
    a.id === 'acc-nu' ? { ...a, dueDay: options.nuDueDay ?? null } : a.id === 'acc-nequi' ? { ...a, initialBalance: options.nequi ?? null } : a,
  );
  const records: MoneyRecords = { expenses, incomes: [], cardPayments: [], receivables: [], collections: [], transfers: [], ...options.money };
  const budgets: Budget[] = options.budget ? [{ id: 'b', categoryId: null, amount: options.budget, period: 'month', active: true, createdAt: NOW, updatedAt: NOW }] : [];
  return {
    preset: 'month',
    analysis: analyzePeriod(expenses, RANGE, TODAY),
    income: options.income ?? 0,
    position: computePosition(accounts, records, TODAY),
    debtChange: debtChange(accounts, records, RANGE),
    budgets: activeBudgetStatuses(budgets, expenses, TODAY),
    categoryName: (id) => catalogs.categories.find((c) => c.id === id)?.name ?? '',
    today: TODAY,
  };
}

/** Intl usa espacios duros entre `$` y el valor. */
const texts = (items: Array<{ text: string }>) => items.map((i) => i.text.replace(/\u00a0/g, ' '));

describe('buildInsights', () => {
  it('sin datos no dice nada', () => {
    expect(buildInsights(input([]))).toEqual([]);
    expect(buildAlerts(input([]))).toEqual([]);
  });

  it('resume gasto, comparación, categoría, proyección, presupuesto y deuda', () => {
    const list = texts(
      buildInsights(
        input([makeExpense({ amount: 100_000, date: '2026-12-05', accountId: 'acc-nu' }), makeExpense({ amount: 80_000, date: '2026-11-05' })], { budget: 400_000 }),
      ),
    );
    expect(list).toEqual([
      'Este mes llevas $ 100.000 en gastos.',
      'Has gastado 25% más que a esta altura del período anterior.',
      'Tu categoría con mayor gasto es Alimentación: $ 100.000 (100%).',
      'Al ritmo actual podrías terminar el período con aproximadamente $ 310.000 de gastos.',
      'Tu presupuesto mensual está utilizado en 25%.',
      'Tu deuda de tarjetas aumentó $ 100.000 en el período.',
    ]);
  });

  it('informa ingresos frente a gastos y dinero por cobrar', () => {
    const receivables = [{ id: 'r', person: 'Juan', amount: 80_000, concept: 'Préstamo', date: TODAY, accountId: null, sourceAccountId: null, createdAt: NOW, updatedAt: NOW }];
    const list = texts(buildInsights(input([makeExpense({ amount: 30_000 })], { income: 100_000, money: { receivables } })));
    expect(list).toContain('Tus ingresos superan tus gastos en $ 70.000.');
    expect(list).toContain('Tienes $ 80.000 pendientes por cobrar.');
  });
});

describe('buildAlerts', () => {
  it('avisa presupuesto superado, saldo negativo y vencimiento cercano, lo grave primero', () => {
    const alerts = buildAlerts(
      input([makeExpense({ amount: 60_000, accountId: 'acc-nu' }), makeExpense({ amount: 50_000 })], { budget: 100_000, nuDueDay: 12, nequi: 20_000 }),
    );
    expect(texts(alerts)).toEqual([
      'Superaste tu presupuesto mensual por $ 10.000.',
      'Nequi aparece con saldo negativo (-$ 30.000). Revisa si falta un ingreso o ajusta el saldo.',
      'El pago de Nu vence el 12 de dic: debes $ 60.000.',
    ]);
  });

  it('no avisa vencimientos lejanos ni de tarjetas sin deuda', () => {
    expect(buildAlerts(input([makeExpense({ accountId: 'acc-nu' })], { nuDueDay: 25 }))).toEqual([]);
    expect(buildAlerts(input([], { nuDueDay: 11 }))).toEqual([]);
  });
});
