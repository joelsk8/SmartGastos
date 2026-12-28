import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { datasetToCsv, CSV_DATASETS } from '../domain/csv';
import { InUseError, ValidationError } from '../domain/errors';
import { computePosition } from '../domain/ledger';
import { seedAccounts, seedCategories, seedPaymentMethods } from '../domain/seed';
import { computePeriodStats } from '../domain/stats';
import { expenseInput } from '../test/fixtures';
import { openAppDB, type AppDB } from './db';
import { createRepositories, type Repositories } from './index';
import { loadMoneyRecords } from './moneyRecords';

const TODAY = '2026-12-20';
let db: AppDB;
let repos: Repositories;
let n = 0;

beforeEach(async () => {
  n += 1;
  db = await openAppDB(`money-${n}`);
  repos = createRepositories(db);
});
afterEach(() => db.close());

const position = async () => computePosition(await repos.accounts.list(), await loadMoneyRecords(db), TODAY);
const setBalance = async (id: string, currentBalance: number | null) => {
  const { name, icon, defaultPaymentMethodId } = await repos.accounts.get(id);
  return repos.accounts.update(id, { name, icon, defaultPaymentMethodId, currentBalance });
};
const balanceOf = async (id: string) => (await position()).assets.find((s) => s.account.id === id)?.balance;
const income = { amount: 2_000_000, description: ' Sueldo ', date: '2026-12-01', accountId: 'acc-bancolombia', type: 'salary' as const };
const loan = { person: 'Juan', amount: 80_000, concept: 'Préstamo', date: '2026-12-02', accountId: 'acc-nequi', sourceAccountId: null };

describe('ingresos y saldo', () => {
  it('crea, edita y elimina; el saldo siempre coincide con los registros', async () => {
    await setBalance('acc-bancolombia', 100_000);
    const created = await repos.incomes.create(income);
    expect(created.description).toBe('Sueldo');
    expect(await balanceOf('acc-bancolombia')).toBe(2_100_000);
    await repos.incomes.update(created.id, { ...income, amount: 1_500_000 });
    expect(await balanceOf('acc-bancolombia')).toBe(1_600_000);
    await repos.incomes.remove(created.id);
    expect(await balanceOf('acc-bancolombia')).toBe(100_000);
  });

  it('rechaza valores inválidos y tarjetas de crédito como destino', async () => {
    await expect(repos.incomes.create({ ...income, amount: 0 })).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.incomes.create({ ...income, accountId: 'acc-nu' })).rejects.toThrow(/no una tarjeta/);
  });

  it('indicar el saldo actual tiene en cuenta los movimientos previos; editar otros datos no lo altera', async () => {
    await repos.expenses.create(expenseInput({ amount: 18_000 }));
    await setBalance('acc-nequi', 50_000);
    expect(await balanceOf('acc-nequi')).toBe(50_000);
    await repos.accounts.update('acc-nequi', { name: 'Nequi mío', icon: 'smartphone' });
    expect(await balanceOf('acc-nequi')).toBe(50_000);
    await repos.expenses.create(expenseInput({ amount: 20_000 }));
    expect(await balanceOf('acc-nequi')).toBe(30_000);
    await setBalance('acc-nequi', null);
    expect(await balanceOf('acc-nequi')).toBeNull();
  });
});

describe('tarjeta de crédito', () => {
  const pay = (amount: number) => repos.cardPayments.create({ cardId: 'acc-nu', accountId: 'acc-bancolombia', amount, date: '2026-12-15' });

  it('compra, pago parcial y pago total: el pago no es un segundo gasto', async () => {
    await setBalance('acc-bancolombia', 500_000);
    await repos.expenses.create(expenseInput({ amount: 200_000, accountId: 'acc-nu' }));
    expect(await position()).toMatchObject({ available: 500_000, debt: 200_000 });

    await pay(50_000);
    expect(await position()).toMatchObject({ available: 450_000, debt: 150_000 });
    const last = await pay(150_000);
    expect(await position()).toMatchObject({ available: 300_000, debt: 0 });

    const stats = computePeriodStats(await repos.expenses.list(), { start: '2026-12-01', end: '2026-12-31' }, TODAY);
    expect(stats).toMatchObject({ total: 200_000, count: 1 });

    await repos.cardPayments.remove(last.id);
    expect(await position()).toMatchObject({ available: 450_000, debt: 150_000 });
  });

  it('no permite pagar más que la deuda, ni siquiera con dos pagos a la vez', async () => {
    await repos.expenses.create(expenseInput({ amount: 100_000, accountId: 'acc-nu' }));
    await expect(pay(100_001)).rejects.toBeInstanceOf(ValidationError);
    const results = await Promise.allSettled([pay(100_000), pay(100_000)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await expect(pay(1)).rejects.toThrow(/no tiene deuda/);
  });

  it('eliminar o editar el gasto actualiza la deuda', async () => {
    const e = await repos.expenses.create(expenseInput({ amount: 100_000, accountId: 'acc-nu' }));
    await repos.expenses.update(e.id, expenseInput({ amount: 70_000, accountId: 'acc-nu' }));
    expect((await position()).debt).toBe(70_000);
    await repos.expenses.remove(e.id);
    expect((await position()).debt).toBe(0);
  });

  it('permite indicar la deuda actual y el día de pago; valida el cambio de tipo', async () => {
    const card = await repos.accounts.create({ name: 'Visa', icon: 'credit-card', kind: 'credit', currentBalance: -300_000, dueDay: 5 });
    expect((await position()).cards.find((c) => c.account.id === card.id)).toMatchObject({ debt: 300_000, nextDue: '2027-01-05' });
    await expect(repos.accounts.update(card.id, { name: 'Visa', icon: '', dueDay: 40 })).rejects.toBeInstanceOf(ValidationError);
    await repos.incomes.create(income);
    await expect(repos.accounts.update('acc-bancolombia', { name: 'Bancolombia', icon: '', kind: 'credit' })).rejects.toThrow(/No se puede cambiar el tipo/);
    // Una tarjeta archivada (inactiva) conserva su deuda.
    await repos.accounts.setArchived(card.id, true);
    expect((await position()).debt).toBe(300_000);
  });
});

describe('por cobrar', () => {
  it('cobro parcial, total, tope y eliminación', async () => {
    await setBalance('acc-nequi', 10_000);
    const r = await repos.receivables.create(loan);
    const collect = (amount: number) => repos.receivables.collect({ receivableId: r.id, accountId: 'acc-nequi', amount, date: '2026-12-10' });
    await collect(30_000);
    expect(await position()).toMatchObject({ available: 40_000, receivable: 50_000 });
    await expect(collect(50_001)).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.receivables.update(r.id, { ...loan, amount: 20_000 })).rejects.toThrow(/Ya cobraste/);
    const last = await collect(50_000);
    expect((await position()).receivables[0]?.state).toBe('collected');
    expect(await repos.expenses.count()).toBe(0);
    await repos.receivables.removeCollection(last.id);
    expect(await position()).toMatchObject({ available: 40_000, receivable: 50_000 });
    await repos.receivables.remove(r.id);
    expect(await repos.receivables.listCollections()).toEqual([]);
    expect(await position()).toMatchObject({ available: 10_000, receivable: 0 });
  });
});

it('una cuenta con ingresos, pagos o cobros no se elimina', async () => {
  const account = await repos.accounts.create({ name: 'Lulo', icon: 'landmark' });
  await repos.incomes.create({ ...income, accountId: account.id });
  expect(await repos.accounts.usageCount(account.id)).toBe(1);
  await expect(repos.accounts.remove(account.id)).rejects.toBeInstanceOf(InUseError);
});

describe('respaldo y CSV', () => {
  async function fill() {
    await setBalance('acc-bancolombia', 500_000);
    await repos.expenses.create(expenseInput({ amount: 200_000, accountId: 'acc-nu' }));
    await repos.incomes.create(income);
    await repos.cardPayments.create({ cardId: 'acc-nu', accountId: 'acc-bancolombia', amount: 50_000, date: '2026-12-15' });
    const r = await repos.receivables.create(loan);
    await repos.receivables.collect({ receivableId: r.id, accountId: 'acc-nequi', amount: 30_000, date: '2026-12-10' });
    await repos.budgets.create({ categoryId: null, amount: 400_000, period: 'month', active: true });
  }

  it('exportar e importar conserva la posición completa', async () => {
    await fill();
    const before = await position();
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));
    const other = await openAppDB(`money-restore-${n}`);
    const restored = createRepositories(other);
    expect(await restored.backup.importAll(backup)).toMatchObject({ expenses: 1, incomes: 1, cardPayments: 1, receivables: 1, collections: 1 });
    expect(computePosition(await restored.accounts.list(), await loadMoneyRecords(other), TODAY)).toEqual(before);
    other.close();
  });

  it('rechaza respaldos con cobros de más o referencias rotas sin tocar los datos', async () => {
    await fill();
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));
    const over = structuredClone(backup);
    over.data.collections[0].amount = 90_000;
    await expect(repos.backup.importAll(over)).rejects.toThrow(/Respaldo inválido/);
    const broken = structuredClone(backup);
    broken.data.cardPayments[0].cardId = 'acc-nequi';
    await expect(repos.backup.importAll(broken)).rejects.toThrow(/tarjeta de crédito/);
    expect((await repos.incomes.list()).length).toBe(1);
  });

  it('un respaldo v3 deduce el tipo de las cuentas e importa sin los datos nuevos', async () => {
    await repos.expenses.create(expenseInput({ amount: 70_000, accountId: 'acc-nu' }));
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));
    backup.schemaVersion = 3;
    for (const key of ['incomes', 'cardPayments', 'receivables', 'collections']) delete backup.data[key];
    for (const a of backup.data.accounts) for (const key of ['kind', 'initialBalance', 'dueDay']) delete a[key];
    await repos.backup.importAll(backup);
    expect((await position()).cards.map((c) => c.account.name)).toEqual(['Nu', 'Tarjeta crédito']);
    expect(await position()).toMatchObject({ available: null, debt: 70_000 });
  });

  it('cada hoja CSV tiene encabezado y el mismo número de columnas por fila', async () => {
    await fill();
    const data = {
      ...(await loadMoneyRecords(db)),
      accounts: await repos.accounts.list(), categories: await repos.categories.list(), paymentMethods: await repos.paymentMethods.list(), budgets: await repos.budgets.list(),
    };
    const lines = (id: (typeof CSV_DATASETS)[number]['id']) => datasetToCsv(id, data, TODAY).csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
    for (const { id } of CSV_DATASETS) {
      const [head = '', ...rows] = lines(id);
      expect(rows.length, id).toBe(datasetToCsv(id, data, TODAY).rows);
      expect(rows.length, id).toBeGreaterThan(0);
      for (const row of rows) expect(row.split(';').length, `${id}: ${row}`).toBe(head.split(';').length);
    }
    expect(lines('movements')).toContain('2026-12-10;Gasto;Almuerzo;Nu;;200000;0;200000');
    expect(lines('movements')).toContain('2026-12-15;Pago de tarjeta;Pago Nu;Bancolombia;Nu;50000;-50000;-50000');
    expect(lines('incomes')[1]).toBe('2026-12-01;2000000;Sueldo;Sueldo;Bancolombia');
    expect(lines('receivables')[1]).toBe('2026-12-02;Juan;Préstamo;80000;30000;50000;Cobro parcial;Nequi;');
    expect(lines('cards')[1]).toBe('Nu;150000;50000;;Activa');
    expect(lines('budgets')[1]?.startsWith('Total general;Mensual;400000;200000;200000;50;')).toBe(true);
  });
});

it('migración v4 → v5: conserva todo y convierte las compras con tarjeta en deuda', async () => {
  const name = `v4-${n}`;
  const now = '2026-12-01T00:00:00.000Z';
  const v4 = await openDB(name, 4, {
    upgrade(database) {
      const expenses = database.createObjectStore('expenses', { keyPath: 'id' });
      for (const [index, path] of [['by-date', 'date'], ['by-account', 'accountId'], ['by-recurring', 'recurringId']] as const) expenses.createIndex(index, path);
      for (const store of ['categories', 'accounts', 'paymentMethods', 'budgets', 'vocabulary', 'recurring']) database.createObjectStore(store, { keyPath: 'id' });
      database.createObjectStore('meta');
    },
  });
  for (const c of seedCategories(now)) await v4.put('categories', c);
  for (const m of seedPaymentMethods(now)) await v4.put('paymentMethods', m);
  const old = seedAccounts(now).map(({ kind: _k, initialBalance: _i, dueDay: _d, ...a }) => a);
  for (const a of old) await v4.put('accounts', a);
  await v4.put('accounts', { ...old[0], id: 'mine', name: 'Crédito Falabella', defaultPaymentMethodId: null });
  await v4.put('expenses', { id: 'e1', ...expenseInput({ amount: 18_000 }), createdAt: now, updatedAt: now });
  await v4.put('expenses', { id: 'e2', ...expenseInput({ amount: 200_000, accountId: 'acc-nu' }), createdAt: now, updatedAt: now });
  const before = await v4.getAll('expenses');
  v4.close();

  const migrated = await openAppDB(name);
  expect(await migrated.getAll('expenses')).toEqual(before);
  const accounts = await createRepositories(migrated).accounts.list();
  for (const a of old) expect(accounts.find((x) => x.id === a.id)).toMatchObject(a);
  expect(accounts.filter((a) => a.kind === 'credit').map((a) => a.name).sort()).toEqual(['Crédito Falabella', 'Nu', 'Tarjeta crédito']);
  expect(computePosition(accounts, await loadMoneyRecords(migrated), TODAY)).toMatchObject({ available: null, debt: 200_000, receivable: 0 });
  migrated.close();
});
