import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { balanceSeries, computePosition, debtChange, nextDueDate } from './ledger';
import type { Account, MoneyRecords } from './types';

const NOW = '2026-12-01T00:00:00.000Z';
const TODAY = '2026-12-20';
const audit = { createdAt: NOW, updatedAt: NOW };

function records(overrides: Partial<MoneyRecords> = {}): MoneyRecords {
  return { expenses: [], incomes: [], cardPayments: [], receivables: [], collections: [], transfers: [], ...overrides };
}

/** Cuentas iniciales con saldo indicado en las que se pasen. */
function accounts(balances: Record<string, number> = {}): Account[] {
  return seedCatalogs().accounts.map((a) => (a.id in balances ? { ...a, initialBalance: balances[a.id]! } : a));
}

const cardOf = (position: ReturnType<typeof computePosition>, id: string) => position.cards.find((c) => c.account.id === id)!;

describe('computePosition', () => {
  it('sin saldos ni ingresos no inventa un disponible negativo', () => {
    const position = computePosition(accounts(), records({ expenses: [makeExpense({ amount: 18000 })] }), TODAY);
    expect(position.available).toBeNull();
    expect(position).toMatchObject({ debt: 0, receivable: 0 });
  });

  it('un gasto con tarjeta sube la deuda y no cambia el dinero disponible', () => {
    const before = accounts({ 'acc-bancolombia': 500_000, 'acc-nequi': 100_000 });
    const position = computePosition(before, records({ expenses: [makeExpense({ amount: 200_000, accountId: 'acc-nu' })] }), TODAY);
    expect(position.available).toBe(600_000);
    expect(position.debt).toBe(200_000);
    expect(cardOf(position, 'acc-nu').debt).toBe(200_000);
  });

  it('un gasto normal baja el disponible de su cuenta', () => {
    const position = computePosition(accounts({ 'acc-nequi': 100_000 }), records({ expenses: [makeExpense({ amount: 18_000 })] }), TODAY);
    expect(position.available).toBe(82_000);
    expect(position.debt).toBe(0);
  });

  it('pagar la tarjeta baja la deuda y el dinero de la cuenta de origen', () => {
    const position = computePosition(
      accounts({ 'acc-bancolombia': 500_000 }),
      records({
        expenses: [makeExpense({ amount: 200_000, accountId: 'acc-nu' })],
        cardPayments: [{ id: 'p1', cardId: 'acc-nu', accountId: 'acc-bancolombia', amount: 50_000, date: '2026-12-15', ...audit }],
      }),
      TODAY,
    );
    expect(position.available).toBe(450_000);
    expect(position.debt).toBe(150_000);
    expect(cardOf(position, 'acc-nu').payments).toHaveLength(1);
  });

  it('una transferencia mueve dinero entre cuentas sin cambiar el disponible', () => {
    const position = computePosition(
      accounts({ 'acc-nequi': 300_000, 'acc-bancolombia': 50_000 }),
      records({ transfers: [{ id: 't1', fromAccountId: 'acc-nequi', toAccountId: 'acc-bancolombia', amount: 100_000, date: '2026-12-15', note: '', ...audit }] }),
      TODAY,
    );
    const balance = (id: string) => position.assets.find((s) => s.account.id === id)?.balance;
    expect(balance('acc-nequi')).toBe(200_000);
    expect(balance('acc-bancolombia')).toBe(150_000);
    expect(position.available).toBe(350_000);
  });

  it('un saldo a favor en una tarjeta no compensa la deuda de otra', () => {
    const position = computePosition(
      [...accounts({ 'acc-nu': 30_000 }), { ...accounts().find((a) => a.id === 'acc-nu')!, id: 'visa', name: 'Visa' }],
      records({ expenses: [makeExpense({ amount: 80_000, accountId: 'visa' })] }),
      TODAY,
    );
    expect(cardOf(position, 'acc-nu').debt).toBe(-30_000);
    expect(position.debt).toBe(80_000);
  });

  it('sin saldo indicado, cuenta desde el primer ingreso', () => {
    const position = computePosition(
      accounts(),
      records({
        expenses: [makeExpense({ amount: 90_000, date: '2026-11-15' }), makeExpense({ amount: 40_000, date: '2026-12-05' })],
        incomes: [{ id: 'i1', amount: 2_000_000, description: 'Sueldo', date: '2026-12-01', accountId: 'acc-nequi', type: 'salary', ...audit }],
      }),
      TODAY,
    );
    expect(position.available).toBe(1_960_000);
  });

  it('por cobrar: préstamo, cobro parcial y total', () => {
    const receivable = { id: 'r1', person: 'Juan', amount: 80_000, concept: 'Préstamo', date: '2026-12-02', accountId: 'acc-nequi', sourceAccountId: 'acc-nequi', ...audit };
    const collection = (id: string, amount: number) => ({ id, receivableId: 'r1', accountId: 'acc-nequi', amount, date: '2026-12-10', ...audit });
    const base = accounts({ 'acc-nequi': 100_000 });
    const pending = computePosition(base, records({ receivables: [receivable] }), TODAY);
    expect(pending).toMatchObject({ available: 20_000, receivable: 80_000 });
    expect(pending.receivables[0]?.state).toBe('pending');
    const partial = computePosition(base, records({ receivables: [receivable], collections: [collection('c1', 30_000)] }), TODAY);
    expect(partial).toMatchObject({ available: 50_000, receivable: 50_000 });
    expect(partial.receivables[0]?.state).toBe('partial');
    const done = computePosition(base, records({ receivables: [receivable], collections: [collection('c1', 30_000), collection('c2', 50_000)] }), TODAY);
    expect(done).toMatchObject({ available: 100_000, receivable: 0 });
    expect(done.receivables[0]?.state).toBe('collected');
  });
});

describe('debtChange', () => {
  it('compras con tarjeta menos pagos del período', () => {
    const data = records({
      expenses: [
        makeExpense({ amount: 200_000, accountId: 'acc-nu', date: '2026-12-05' }),
        makeExpense({ amount: 99_000, accountId: 'acc-nu', date: '2026-11-05' }),
        makeExpense({ amount: 10_000, accountId: 'acc-nequi', date: '2026-12-05' }),
      ],
      cardPayments: [{ id: 'p1', cardId: 'acc-nu', accountId: 'acc-bancolombia', amount: 250_000, date: '2026-12-15', ...audit }],
    });
    expect(debtChange(accounts(), data, { start: '2026-12-01', end: '2026-12-31' })).toBe(-50_000);
  });
});

describe('nextDueDate', () => {
  it('usa el mes actual o el siguiente y respeta los meses cortos', () => {
    expect(nextDueDate(20, TODAY)).toBe('2026-12-20');
    expect(nextDueDate(5, TODAY)).toBe('2027-01-05');
    expect(nextDueDate(31, '2027-02-10')).toBe('2027-02-28');
  });
});

describe('balanceSeries', () => {
  const data = records({
    expenses: [makeExpense({ amount: 10_000, date: '2026-12-02' })],
    incomes: [{ id: 'i1', amount: 50_000, description: 'Venta', date: '2026-12-04', accountId: 'acc-nequi', type: null, ...audit }],
  });
  it('acumula por día y no proyecta el futuro', () => {
    const keys = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
    expect(balanceSeries(accounts({ 'acc-nequi': 100_000 }), data, keys, 'day', '2026-12-04').map((p) => p.balance)).toEqual([null, 90_000, 90_000, 140_000, null]);
  });
  it('acumula por mes', () => {
    const series = balanceSeries(accounts({ 'acc-nequi': 100_000 }), data, ['2026-11', '2026-12', '2027-01'], 'month', '2026-12-04');
    expect(series.map((p) => p.balance)).toEqual([null, 140_000, null]);
  });
  it('coincide con el disponible actual', () => {
    const acc = accounts({ 'acc-nequi': 100_000 });
    expect(balanceSeries(acc, data, [TODAY], 'day', TODAY)[0]?.balance).toBe(computePosition(acc, data, TODAY).available);
  });
});
