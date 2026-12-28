import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup } from '../../domain/backup';
import { computePosition } from '../../domain/ledger';
import { nodeDriver } from '../../test/engines';
import { expenseInput, makeExpense } from '../../test/fixtures';
import { openAppDB } from '../db';
import { createRepositories, type Repositories } from '../index';
import { loadMoneyRecords } from '../moneyRecords';
import type { AppDB } from '../storage';
import type { SqlDriver } from './driver';
import { migrate, MIGRATIONS } from './migrations';
import { columnsOf, TABLES, type RecordStore } from './schema';
import { SqliteDB } from './sqliteDB';

const STORES = Object.keys(TABLES) as RecordStore[];
const TODAY = '2026-12-20';
const ddl = (sql: string) => (d: SqlDriver) => d.run([{ sql, params: [] }]);

let driver: SqlDriver;
let db: AppDB;
let repos: Repositories;

beforeEach(async () => {
  driver = nodeDriver();
  await migrate(driver);
  db = new SqliteDB(driver);
  repos = createRepositories(db);
});

const versions = async () => (await driver.query('SELECT "version" FROM "schema_migrations" ORDER BY "version"')).map((r) => r.version);

describe('migraciones de SQLite', () => {
  it('crea una tabla por almacén, con las columnas y los índices que espera el motor', async () => {
    for (const store of STORES) {
      const columns = (await driver.query(`PRAGMA table_info("${store}")`)).map((c) => c.name);
      expect(columns.sort(), store).toEqual(columnsOf(store).map(([name]) => name).sort());
      const indexed: unknown[] = [];
      for (const { name } of await driver.query(`PRAGMA index_list("${store}")`)) indexed.push((await driver.query(`PRAGMA index_info("${name}")`))[0]?.name);
      expect(indexed, store).toEqual(expect.arrayContaining(Object.values(TABLES[store].indexes)));
    }
    expect(await versions()).toEqual(MIGRATIONS.map((m) => m.version));
  });

  it('volver a abrir no repite migraciones ni datos iniciales, aunque el usuario los haya borrado', async () => {
    await repos.accounts.remove('acc-daviplata');
    await migrate(driver);
    expect(await versions()).toEqual(MIGRATIONS.map((m) => m.version));
    expect(await repos.accounts.list()).toHaveLength(6);
  });

  it('una versión nueva se aplica sobre los datos existentes sin perderlos', async () => {
    const before = await repos.expenses.create(expenseInput());
    const next = Math.max(...MIGRATIONS.map((m) => m.version)) + 1;
    await migrate(driver, [...MIGRATIONS, { version: next, up: ddl('ALTER TABLE "expenses" ADD COLUMN "tag" TEXT') }]);
    expect((await versions()).at(-1)).toBe(next);
    expect(await repos.expenses.list()).toEqual([before]);
  });

  it('si una migración falla no cambia nada, y una base más nueva no se abre', async () => {
    const before = await repos.expenses.create(expenseInput());
    const broken = { version: 90, up: async (d: SqlDriver) => { await ddl('DROP TABLE "expenses"')(d); throw new Error('falla'); } };
    await expect(migrate(driver, [...MIGRATIONS, broken])).rejects.toThrow('falla');
    expect(await repos.expenses.list()).toEqual([before]);
    expect(await versions()).not.toContain(90);

    await driver.run([{ sql: 'INSERT INTO "schema_migrations" VALUES (99, ?)', params: [TODAY] }]);
    await expect(migrate(driver)).rejects.toThrow(/Actualiza la aplicación/);
  });
});

describe('transacciones de SQLite', () => {
  it('si una operación falla se deshacen todas', async () => {
    const tx = db.transaction(['expenses'], 'readwrite');
    const store = tx.objectStore('expenses');
    await store.add(makeExpense({ id: 'a' }));
    await expect(store.add(makeExpense({ id: 'a' }))).rejects.toThrow(/UNIQUE/);
    await expect(tx.done).rejects.toThrow(/UNIQUE/);
    expect(await db.count('expenses')).toBe(0);
  });

  it('abort deshace los cambios y libera la base', async () => {
    const tx = db.transaction(['expenses'], 'readwrite');
    await tx.objectStore('expenses').add(makeExpense({ id: 'a' }));
    tx.abort();
    await expect(tx.done).rejects.toThrow(/cancelada/);
    await expect(tx.objectStore('expenses').get('a')).rejects.toThrow(/ya terminó/);
    expect(await db.count('expenses')).toBe(0);
  });

  it('se confirma sola y las simultáneas se ejecutan en orden, sin pisarse', async () => {
    await db.put('meta', 0, 'n');
    const increment = async () => {
      const store = db.transaction(['meta'], 'readwrite').objectStore('meta');
      await store.put(((await store.get('n')) as number) + 1, 'n');
    };
    await Promise.all(Array.from({ length: 20 }, increment));
    expect(await db.get('meta', 'n')).toBe(20);
  });

  it('un error al iniciar o confirmar se informa y no bloquea lo siguiente', async () => {
    const failing = new SqliteDB({ ...driver, commit: () => Promise.reject(new Error('disco lleno')) });
    await expect(failing.add('expenses', makeExpense({ id: 'a' }))).rejects.toThrow('disco lleno');
    expect(await failing.count('expenses')).toBe(0);
    const closed = new SqliteDB({ ...driver, begin: () => Promise.reject(new Error('cerrada')) });
    await expect(closed.add('expenses', makeExpense({ id: 'a' }))).rejects.toThrow('cerrada');
    expect(await closed.count('expenses')).toBe(0);
  });

  it('guarda texto con comillas, emojis y SQL tal cual', async () => {
    const description = `Café "O'Brien" 🍕; DROP TABLE "expenses"; -- returning *`;
    const created = await repos.expenses.create(expenseInput({ description, note: 'línea 1\nlínea 2' }));
    expect(await repos.expenses.get(created.id)).toEqual(created);
  });
});

/** Base de la web con un registro de cada tipo. */
async function filledWeb(name: string) {
  const web = await openAppDB(name);
  const r = createRepositories(web);
  const { name: account, icon, defaultPaymentMethodId } = await r.accounts.get('acc-bancolombia');
  await r.accounts.update('acc-bancolombia', { name: account, icon, defaultPaymentMethodId, currentBalance: 900_000 });
  await r.expenses.create(expenseInput({ amount: 200_000, accountId: 'acc-nu' }));
  await r.expenses.create(expenseInput({ subcategoryId: null }));
  await r.incomes.create({ amount: 50_000, description: 'Venta', date: TODAY, accountId: 'acc-bancolombia', type: null });
  await r.cardPayments.create({ cardId: 'acc-nu', accountId: 'acc-bancolombia', amount: 50_000, date: TODAY });
  await r.transfers.create({ fromAccountId: 'acc-bancolombia', toAccountId: 'acc-nequi', amount: 70_000, date: TODAY, note: '' });
  const loan = await r.receivables.create({ person: 'Ana', amount: 80_000, concept: 'Préstamo', date: TODAY, accountId: 'acc-nequi', sourceAccountId: 'acc-bancolombia' });
  await r.receivables.collect({ receivableId: loan.id, accountId: 'acc-nequi', amount: 30_000, date: TODAY });
  await r.budgets.create({ categoryId: null, amount: 1_000_000, period: 'month', active: false });
  await r.vocabulary.create({ term: 'guandolo', categoryId: 'cat-alimentacion', subcategoryId: null });
  await r.recurring.create({ description: 'Arriendo', amount: 900_000, categoryId: 'cat-hogar', subcategoryId: null, accountId: 'acc-bancolombia', paymentMethodId: 'pm-pse', frequency: 'month', nextDate: '2027-01-31', active: true });
  await r.categories.create({ name: 'Viajes', icon: 'plane', color: '#123456' });
  return { db: web, repos: r };
}
const everything = async (source: AppDB) => Object.fromEntries(await Promise.all(STORES.map(async (s) => [s, await source.getAll(s)] as const)));
const json = (value: unknown) => JSON.parse(JSON.stringify(value));

describe('pasar los datos de la web al celular con un respaldo', () => {
  it('todos los registros llegan idénticos y vuelven idénticos', async () => {
    const web = await filledWeb('web-1');
    const original = await everything(web.db);
    for (const store of STORES) expect(original[store]?.length, store).toBeGreaterThan(0);
    await repos.backup.importAll(json(await web.repos.backup.exportAll()));
    expect(await everything(db)).toEqual(original);
    const position = async (r: Repositories, d: AppDB) => computePosition(await r.accounts.list(), await loadMoneyRecords(d), TODAY);
    expect(await position(repos, db)).toEqual(await position(web.repos, web.db));

    const back = await openAppDB('web-2');
    await createRepositories(back).backup.importAll(json(await repos.backup.exportAll()));
    expect(await everything(back)).toEqual(original);
  });

  it('acepta respaldos de todas las versiones anteriores', async () => {
    const full = json(await (await filledWeb('web-3')).repos.backup.exportAll());
    const strip = (backup: { schemaVersion: number; data: Record<string, unknown> }, version: number, keys: string[]) => {
      backup.schemaVersion = version;
      for (const key of keys) delete backup.data[key];
      return backup;
    };
    const money = ['incomes', 'cardPayments', 'receivables', 'collections', 'transfers'];
    const removed: Record<number, string[]> = { 5: [], 4: ['transfers'], 3: money, 2: [...money, 'vocabulary', 'recurring'], 1: [...money, 'vocabulary', 'recurring', 'budgets'] };
    for (const [version, keys] of Object.entries(removed)) {
      expect(await repos.backup.importAll(strip(json(full), Number(version), keys)), `v${version}`).toMatchObject({ expenses: 2 });
      expect(await repos.expenses.list()).toHaveLength(2);
      expect(await repos.transfers.list()).toHaveLength(version === '5' ? 1 : 0);
    }
  });

  it('un respaldo inválido no toca los datos', async () => {
    await repos.expenses.create(expenseInput());
    const before = await everything(db);
    const bad = json(await repos.backup.exportAll());
    bad.data.expenses[0].categoryId = 'no-existe';
    await expect(repos.backup.importAll(bad)).rejects.toThrow(/Respaldo inválido/);
    expect(await everything(db)).toEqual(before);
  });

  it('restaura miles de gastos con pocas llamadas nativas', async () => {
    let calls = 0;
    const counted = new SqliteDB({ ...driver, run: (s) => ((calls += 1), driver.run(s)) });
    const { data } = await repos.backup.exportAll();
    const backup = json(createBackup({ ...data, expenses: Array.from({ length: 5000 }, (_, i) => makeExpense({ id: `e${i}` })) }));
    await createRepositories(counted).backup.importAll(backup);
    expect(await counted.count('expenses')).toBe(5000);
    expect(calls).toBeLessThan(5);
  });
});

it('unir tarjetas pasa compras, pagos y deuda', async () => {
  const visa = await repos.accounts.create({ name: 'Visa', icon: 'credit-card', defaultPaymentMethodId: null, kind: 'credit' });
  await repos.expenses.create(expenseInput({ amount: 90_000, accountId: visa.id }));
  await repos.cardPayments.create({ cardId: visa.id, accountId: 'acc-nequi', amount: 15_000, date: TODAY });
  await repos.cardPayments.mergeCards(visa.id, 'acc-nu');
  const { cards, debt } = computePosition(await repos.accounts.list(), await loadMoneyRecords(db), TODAY);
  expect(debt).toBe(75_000);
  expect(cards.map((c) => c.account.name)).toEqual(['Nu']);
});
