import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError, InUseError, ValidationError } from '../domain/errors';
import { seedAccounts, seedCategories, seedPaymentMethods } from '../domain/seed';
import { onSqlite, openTestDB } from '../test/engines';
import { expenseInput } from '../test/fixtures';
import { openAppDB } from './db';
import { createRepositories, type Repositories } from './index';
import type { AppDB } from './storage';

let dbName: string;
let db: AppDB;
let repos: Repositories;
let n = 0;

beforeEach(async () => {
  n += 1;
  dbName = `test-${n}`;
  db = await openTestDB(dbName);
  repos = createRepositories(db);
});

afterEach(() => db.close());

async function reopen() {
  db.close();
  db = await openTestDB(dbName);
  repos = createRepositories(db);
}

describe('datos iniciales', () => {
  it('crea las 13 categorías con subcategorías', async () => {
    const categories = await repos.categories.list();
    expect(categories.map((c) => c.name)).toEqual([
      'Alimentación', 'Transporte', 'Hogar', 'Compras', 'Entretenimiento', 'Salud', 'Educación',
      'Ropa', 'Tecnología', 'Suscripciones', 'Deudas', 'Mascotas', 'Otros',
    ]);
    expect(categories.every((c) => c.subcategories.length >= 4)).toBe(true);
  });

  it('crea las cuentas y métodos de pago', async () => {
    expect((await repos.accounts.list()).map((a) => a.name)).toEqual([
      'Efectivo', 'Nequi', 'Daviplata', 'Bancolombia', 'Nu', 'Otro banco', 'Tarjeta débito',
    ]);
    expect((await repos.paymentMethods.list()).map((m) => m.name)).toEqual([
      'Efectivo', 'Tarjeta débito', 'Tarjeta crédito', 'Transferencia', 'PSE', 'Pago móvil', 'Otro',
    ]);
  });

  it('no duplica los datos iniciales al reabrir', async () => {
    await reopen();
    expect(await repos.categories.list()).toHaveLength(13);
    expect(await repos.accounts.list()).toHaveLength(7);
  });
});

describe('ExpenseRepository', () => {
  it('crea, consulta, edita y elimina un gasto', async () => {
    const created = await repos.expenses.create(expenseInput({ description: '  Almuerzo  ' }));
    expect(created.id).toBeTruthy();
    expect(created.description).toBe('Almuerzo');
    expect(await repos.expenses.get(created.id)).toEqual(created);

    const updated = await repos.expenses.update(created.id, expenseInput({ amount: 22000, note: 'con postre' }));
    expect(updated).toMatchObject({ id: created.id, amount: 22000, note: 'con postre', createdAt: created.createdAt });

    await repos.expenses.remove(created.id);
    expect(await repos.expenses.list()).toEqual([]);
    await expect(repos.expenses.get(created.id)).rejects.toThrow(/no encontrado/);
  });

  it('persiste los gastos al cerrar y reabrir la base de datos', async () => {
    const created = await repos.expenses.create(expenseInput());
    await reopen();
    expect(await repos.expenses.list()).toEqual([created]);
  });

  it('rechaza gastos inválidos sin guardarlos', async () => {
    await expect(repos.expenses.create(expenseInput({ amount: 0, categoryId: 'x' }))).rejects.toBeInstanceOf(ValidationError);
    expect(await repos.expenses.count()).toBe(0);
  });

  it('lista por rango de fechas ordenado del más reciente al más antiguo', async () => {
    await repos.expenses.create(expenseInput({ date: '2026-11-30', description: 'Fuera' }));
    await repos.expenses.create(expenseInput({ date: '2026-12-01', time: '08:00', description: 'A' }));
    await repos.expenses.create(expenseInput({ date: '2026-12-01', time: '20:00', description: 'B' }));
    const list = await repos.expenses.listByRange({ start: '2026-12-01', end: '2026-12-31' });
    expect(list.map((e) => e.description)).toEqual(['B', 'A']);
  });
});

describe('CatalogRepository (cuentas y métodos)', () => {
  it('crea, renombra y valida nombres duplicados', async () => {
    const created = await repos.accounts.create({ name: 'Lulo', icon: '💳' });
    expect((await repos.accounts.list()).at(-1)?.name).toBe('Lulo');
    await expect(repos.accounts.create({ name: 'nequi', icon: '' })).rejects.toBeInstanceOf(ValidationError);
    const renamed = await repos.accounts.update(created.id, { name: 'Lulo Bank', icon: '💜' });
    expect(renamed).toMatchObject({ name: 'Lulo Bank', icon: '💜' });
  });

  it('elimina si no está en uso y exige archivar si lo está', async () => {
    const free = await repos.paymentMethods.create({ name: 'Bono', icon: '🎟️' });
    await repos.paymentMethods.remove(free.id);
    expect((await repos.paymentMethods.list()).some((m) => m.id === free.id)).toBe(false);

    await repos.expenses.create(expenseInput({ accountId: 'acc-daviplata' }));
    expect(await repos.accounts.usageCount('acc-daviplata')).toBe(1);
    await expect(repos.accounts.remove('acc-daviplata')).rejects.toBeInstanceOf(InUseError);
    const archived = await repos.accounts.setArchived('acc-daviplata', true);
    expect(archived.archived).toBe(true);
  });

  it('impide archivar el último elemento activo', async () => {
    const methods = await repos.paymentMethods.list();
    for (const m of methods.slice(1)) await repos.paymentMethods.setArchived(m.id, true);
    await expect(repos.paymentMethods.setArchived(methods[0]!.id, true)).rejects.toBeInstanceOf(DomainError);
  });

  it('un gasto existente con cuenta archivada se puede seguir editando', async () => {
    const expense = await repos.expenses.create(expenseInput({ accountId: 'acc-bancolombia' }));
    await repos.accounts.setArchived('acc-bancolombia', true);
    await expect(repos.expenses.create(expenseInput({ accountId: 'acc-bancolombia' }))).rejects.toBeInstanceOf(ValidationError);
    const updated = await repos.expenses.update(expense.id, expenseInput({ accountId: 'acc-bancolombia', amount: 1 }));
    expect(updated.amount).toBe(1);
  });
});

describe('CategoryRepository', () => {
  it('crea categorías con color y valida', async () => {
    const created = await repos.categories.create({ name: 'Viajes', icon: '✈️', color: '#0F766E' });
    expect(created).toMatchObject({ name: 'Viajes', color: '#0f766e', subcategories: [] });
    await expect(repos.categories.create({ name: 'Salud', icon: '', color: '#000000' })).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.categories.create({ name: 'Otra', icon: '', color: 'red' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('administra subcategorías', async () => {
    const sub = await repos.categories.addSubcategory('cat-mascotas', 'Guardería');
    await repos.categories.renameSubcategory('cat-mascotas', sub.id, 'Guardería canina');
    await expect(repos.categories.addSubcategory('cat-mascotas', 'comida')).rejects.toBeInstanceOf(ValidationError);
    let category = await repos.categories.get('cat-mascotas');
    expect(category.subcategories.find((s) => s.id === sub.id)?.name).toBe('Guardería canina');

    await repos.categories.setSubcategoryArchived('cat-mascotas', sub.id, true);
    category = await repos.categories.get('cat-mascotas');
    expect(category.subcategories.find((s) => s.id === sub.id)?.archived).toBe(true);

    await repos.categories.removeSubcategory('cat-mascotas', sub.id);
    category = await repos.categories.get('cat-mascotas');
    expect(category.subcategories.some((s) => s.id === sub.id)).toBe(false);
  });

  it('no elimina categorías ni subcategorías en uso', async () => {
    await repos.expenses.create(expenseInput());
    await expect(repos.categories.remove('cat-alimentacion')).rejects.toBeInstanceOf(InUseError);
    await expect(repos.categories.removeSubcategory('cat-alimentacion', 'cat-alimentacion--almuerzo')).rejects.toBeInstanceOf(InUseError);
    await repos.categories.remove('cat-mascotas');
    expect(await repos.categories.list()).toHaveLength(12);
  });
});

describe('SettingsRepository', () => {
  it('recuerda la última cuenta y método usados', async () => {
    expect(await repos.settings.getLastUsed()).toEqual({ accountId: null, paymentMethodId: null });
    await repos.settings.setLastUsed({ accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' });
    await reopen();
    expect(await repos.settings.getLastUsed()).toEqual({ accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' });
  });
});

describe('BackupRepository', () => {
  it('exporta e importa reemplazando todos los datos', async () => {
    await repos.expenses.create(expenseInput({ description: 'Respaldado' }));
    await repos.accounts.create({ name: 'Lulo', icon: '💳', defaultPaymentMethodId: 'pm-tarjeta-credito' });
    await repos.budgets.create({ categoryId: 'cat-alimentacion', amount: 500000, period: 'month', active: true });
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));
    expect(backup.schemaVersion).toBe(5);

    await repos.expenses.create(expenseInput({ description: 'Posterior' }));
    await repos.categories.create({ name: 'Temporal', icon: '', color: '#000000' });
    await repos.budgets.create({ categoryId: null, amount: 1, period: 'week', active: true });

    const summary = await repos.backup.importAll(backup);
    expect(summary).toMatchObject({ expenses: 1, categories: 13, accounts: 8, paymentMethods: 7, budgets: 1, vocabulary: 0, recurring: 0 });
    expect((await repos.expenses.list()).map((e) => e.description)).toEqual(['Respaldado']);
    expect((await repos.categories.list()).some((c) => c.name === 'Temporal')).toBe(false);
    expect((await repos.budgets.list()).map((b) => b.categoryId)).toEqual(['cat-alimentacion']);
    expect((await repos.accounts.list()).find((a) => a.name === 'Lulo')?.defaultPaymentMethodId).toBe('pm-tarjeta-credito');
  });

  it('no modifica nada si el respaldo es inválido', async () => {
    await repos.expenses.create(expenseInput());
    await expect(repos.backup.importAll({ app: 'Otra' })).rejects.toBeInstanceOf(DomainError);
    expect(await repos.expenses.count()).toBe(1);
  });
});

describe('BudgetRepository', () => {
  const input = { categoryId: 'cat-alimentacion', amount: 600000, period: 'month' as const, active: true };

  it('crea, edita, activa/desactiva y elimina', async () => {
    const created = await repos.budgets.create(input);
    expect(created).toMatchObject(input);
    const updated = await repos.budgets.update(created.id, { ...input, amount: 700000, period: 'week' });
    expect(updated).toMatchObject({ amount: 700000, period: 'week', createdAt: created.createdAt });
    expect((await repos.budgets.setActive(created.id, false)).active).toBe(false);
    await repos.budgets.remove(created.id);
    expect(await repos.budgets.list()).toEqual([]);
  });

  it('valida y evita duplicados por categoría y período', async () => {
    await repos.budgets.create(input);
    await expect(repos.budgets.create(input)).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.budgets.create({ ...input, amount: 0, period: 'week' })).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.budgets.create({ ...input, categoryId: 'nope' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('persiste al reabrir y lista los generales primero', async () => {
    await repos.budgets.create(input);
    await repos.budgets.create({ ...input, categoryId: null });
    await reopen();
    expect((await repos.budgets.list()).map((b) => b.categoryId)).toEqual([null, 'cat-alimentacion']);
  });

  it('al eliminar una categoría se eliminan sus presupuestos', async () => {
    await repos.budgets.create({ ...input, categoryId: 'cat-mascotas' });
    await repos.budgets.create({ ...input, categoryId: null });
    await repos.categories.remove('cat-mascotas');
    expect((await repos.budgets.list()).map((b) => b.categoryId)).toEqual([null]);
  });
});

describe('método de pago por defecto de las cuentas', () => {
  it('los datos iniciales lo traen y se puede cambiar', async () => {
    const accounts = await repos.accounts.list();
    expect(accounts.find((a) => a.id === 'acc-nequi')?.defaultPaymentMethodId).toBe('pm-pago-movil');
    expect(accounts.find((a) => a.id === 'acc-bancolombia')?.defaultPaymentMethodId).toBeNull();
    const updated = await repos.accounts.update('acc-bancolombia', { name: 'Bancolombia', icon: '🏦', defaultPaymentMethodId: 'pm-transferencia' });
    expect(updated.defaultPaymentMethodId).toBe('pm-transferencia');
    await expect(repos.accounts.update('acc-bancolombia', { name: 'Bancolombia', icon: '🏦', defaultPaymentMethodId: 'nope' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('al eliminar un método, las cuentas que lo usaban quedan sin método por defecto', async () => {
    const method = await repos.paymentMethods.create({ name: 'Bre-B', icon: '⚡' });
    const account = await repos.accounts.create({ name: 'Lulo', icon: '💳', defaultPaymentMethodId: method.id });
    await repos.paymentMethods.remove(method.id);
    expect((await repos.accounts.get(account.id)).defaultPaymentMethodId).toBeNull();
  });
});

describe('ExpenseRepository.restore', () => {
  it('restaura un gasto eliminado conservando su id', async () => {
    const created = await repos.expenses.create(expenseInput());
    await repos.expenses.remove(created.id);
    await repos.expenses.restore(created);
    expect(await repos.expenses.get(created.id)).toEqual(created);
  });
});

describe.skipIf(onSqlite)('migración v1 → v2', () => {
  it('conserva los datos, crea presupuestos y asigna métodos por defecto', async () => {
    const name = `legacy-${n}`;
    // Base de datos tal como la creaba la Fase 1 (versión 1, sin presupuestos).
    const legacy = await openDB(name, 1, {
      upgrade(database) {
        const expenses = database.createObjectStore('expenses', { keyPath: 'id' });
        expenses.createIndex('by-date', 'date');
        expenses.createIndex('by-category', 'categoryId');
        expenses.createIndex('by-subcategory', 'subcategoryId');
        expenses.createIndex('by-account', 'accountId');
        expenses.createIndex('by-payment-method', 'paymentMethodId');
        database.createObjectStore('categories', { keyPath: 'id' });
        database.createObjectStore('accounts', { keyPath: 'id' });
        database.createObjectStore('paymentMethods', { keyPath: 'id' });
        database.createObjectStore('meta');
      },
    });
    const now = '2026-01-01T00:00:00.000Z';
    for (const c of seedCategories(now)) await legacy.put('categories', c);
    for (const m of seedPaymentMethods(now)) await legacy.put('paymentMethods', m);
    for (const a of seedAccounts(now)) {
      const { defaultPaymentMethodId: _omit, ...v1Account } = a;
      await legacy.put('accounts', v1Account);
    }
    await legacy.put('accounts', { id: 'custom', name: 'Mi banco', icon: '🏦', archived: false, order: 9, createdAt: now, updatedAt: now });
    await legacy.put('expenses', { id: 'old', ...expenseInput(), createdAt: now, updatedAt: now });
    legacy.close();

    const migrated = await openAppDB(name);
    const r = createRepositories(migrated);
    expect((await r.expenses.get('old')).description).toBe('Almuerzo');
    expect(await r.budgets.list()).toEqual([]);
    const accounts = await r.accounts.list();
    expect(accounts.find((a) => a.id === 'acc-nequi')?.defaultPaymentMethodId).toBe('pm-pago-movil');
    expect(accounts.find((a) => a.id === 'custom')?.defaultPaymentMethodId).toBeNull();
    migrated.close();
  });
});

describe('VocabularyRepository', () => {
  const input = { term: 'Guandolo', categoryId: 'cat-alimentacion', subcategoryId: 'cat-alimentacion--cafe-y-snacks' };

  it('crea, lista, edita y elimina; persiste al reabrir', async () => {
    const created = await repos.vocabulary.create(input);
    expect(created).toMatchObject({ term: 'Guandolo', normalized: 'guandolo' });
    await reopen();
    const updated = await repos.vocabulary.update(created.id, { ...input, term: 'guandolo frío', subcategoryId: null });
    expect(updated).toMatchObject({ normalized: 'guandolo frio', subcategoryId: null, createdAt: created.createdAt });
    expect(await repos.vocabulary.list()).toHaveLength(1);
    await repos.vocabulary.remove(created.id);
    expect(await repos.vocabulary.list()).toEqual([]);
  });

  it('impide duplicados y conflictos con cuentas', async () => {
    await repos.vocabulary.create(input);
    await expect(repos.vocabulary.create({ ...input, term: 'GUANDOLO' })).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.vocabulary.create({ ...input, term: 'Nequi' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('el índice único bloquea duplicados aunque se salte la validación', async () => {
    await repos.vocabulary.create(input);
    const now = new Date().toISOString();
    await expect(
      db.add('vocabulary', { id: 'x', term: 'guandolo', normalized: 'guandolo', categoryId: 'cat-otros', subcategoryId: null, createdAt: now, updatedAt: now }),
    ).rejects.toThrow();
  });

  it('al eliminar la categoría se eliminan sus términos; al eliminar la subcategoría quedan en la categoría', async () => {
    const sub = await repos.categories.addSubcategory('cat-mascotas', 'Juguetes');
    await repos.vocabulary.create({ term: 'pelota', categoryId: 'cat-mascotas', subcategoryId: sub.id });
    await repos.vocabulary.create({ term: 'arena', categoryId: 'cat-mascotas', subcategoryId: null });
    await repos.vocabulary.create(input);
    await repos.categories.removeSubcategory('cat-mascotas', sub.id);
    expect((await repos.vocabulary.list()).find((t) => t.term === 'pelota')?.subcategoryId).toBeNull();
    await repos.categories.remove('cat-mascotas');
    expect((await repos.vocabulary.list()).map((t) => t.term)).toEqual(['Guandolo']);
  });
});

describe('RecurringRepository', () => {
  const input = {
    description: ' Arriendo ',
    amount: 1_200_000,
    categoryId: 'cat-hogar',
    subcategoryId: null,
    accountId: 'acc-bancolombia',
    paymentMethodId: 'pm-transferencia',
    frequency: 'month' as const,
    nextDate: '2026-01-31',
    active: true,
  };

  it('crea, edita, activa/desactiva y elimina', async () => {
    const created = await repos.recurring.create(input);
    expect(created).toMatchObject({ description: 'Arriendo', anchorDay: 31 });
    const updated = await repos.recurring.update(created.id, { ...input, amount: 1_300_000 });
    expect(updated).toMatchObject({ amount: 1_300_000, anchorDay: 31 });
    expect((await repos.recurring.setActive(created.id, false)).active).toBe(false);
    await reopen();
    expect((await repos.recurring.get(created.id)).active).toBe(false);
    await repos.recurring.remove(created.id);
    expect(await repos.recurring.list()).toEqual([]);
    await expect(repos.recurring.create({ ...input, amount: 0 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('registra la ocurrencia con su fecha, la marca y avanza respetando el día 31', async () => {
    const r = await repos.recurring.create(input);
    const first = await repos.recurring.register(r.id, '2026-01-31', '09:00');
    expect(first).toMatchObject({ date: '2026-01-31', time: '09:00', amount: 1_200_000, recurringId: r.id, description: 'Arriendo' });
    expect((await repos.recurring.get(r.id)).nextDate).toBe('2026-02-28');
    await repos.recurring.register(r.id, '2026-02-28');
    expect((await repos.recurring.get(r.id)).nextDate).toBe('2026-03-31');
    expect(await db.countFromIndex('expenses', 'by-recurring', r.id)).toBe(2);
  });

  it('no duplica: registrar dos veces la misma fecha (o a la vez) solo crea un gasto', async () => {
    const r = await repos.recurring.create(input);
    const results = await Promise.allSettled([repos.recurring.register(r.id, '2026-01-31'), repos.recurring.register(r.id, '2026-01-31')]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await expect(repos.recurring.register(r.id, '2026-01-31')).rejects.toThrow(/ya fue registrado/);
    expect(await repos.expenses.count()).toBe(1);
  });

  it('omitir avanza sin crear gasto; los desactivados no se registran', async () => {
    const r = await repos.recurring.create(input);
    await repos.recurring.skip(r.id, '2026-01-31');
    expect((await repos.recurring.get(r.id)).nextDate).toBe('2026-02-28');
    await expect(repos.recurring.skip(r.id, '2026-01-31')).rejects.toBeInstanceOf(DomainError);
    await repos.recurring.setActive(r.id, false);
    await expect(repos.recurring.register(r.id, '2026-02-28')).rejects.toThrow(/desactivado/);
    expect(await repos.expenses.count()).toBe(0);
  });

  it('editar o restaurar un gasto generado conserva su origen', async () => {
    const r = await repos.recurring.create(input);
    const expense = await repos.recurring.register(r.id, '2026-01-31');
    const edited = await repos.expenses.update(expense.id, { ...expenseInput(), description: 'Arriendo enero' });
    expect(edited.recurringId).toBe(r.id);
    await repos.expenses.remove(expense.id);
    await repos.expenses.restore(edited);
    expect((await repos.expenses.get(expense.id)).recurringId).toBe(r.id);
  });

  it('un recurrente cuenta como uso: la cuenta y la categoría no se eliminan (se archivan)', async () => {
    const account = await repos.accounts.create({ name: 'Lulo', icon: '💳' });
    await repos.recurring.create({ ...input, accountId: account.id, categoryId: 'cat-mascotas' });
    expect(await repos.accounts.usageCount(account.id)).toBe(1);
    await expect(repos.accounts.remove(account.id)).rejects.toBeInstanceOf(InUseError);
    expect(await repos.categories.usageCount('cat-mascotas')).toBe(1);
    await expect(repos.categories.remove('cat-mascotas')).rejects.toBeInstanceOf(InUseError);
  });
});

describe('respaldo con datos v3', () => {
  it('exporta e importa vocabulario, recurrentes y el origen de los gastos', async () => {
    await repos.vocabulary.create({ term: 'guandolo', categoryId: 'cat-alimentacion', subcategoryId: null });
    const r = await repos.recurring.create({
      description: 'Netflix', amount: 38900, categoryId: 'cat-suscripciones', subcategoryId: null, accountId: 'acc-nu',
      paymentMethodId: 'pm-tarjeta-credito', frequency: 'month', nextDate: '2026-12-15', active: true,
    });
    const generated = await repos.recurring.register(r.id, '2026-12-15');
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));

    await repos.vocabulary.remove((await repos.vocabulary.list())[0]!.id);
    await repos.recurring.remove(r.id);
    const summary = await repos.backup.importAll(backup);
    expect(summary).toMatchObject({ vocabulary: 1, recurring: 1, expenses: 1 });
    await reopen();
    expect((await repos.vocabulary.list())[0]?.term).toBe('guandolo');
    expect((await repos.recurring.get(r.id)).nextDate).toBe('2027-01-15');
    expect((await repos.expenses.get(generated.id)).recurringId).toBe(r.id);
  });
});

describe.skipIf(onSqlite)('migraciones v2 → v6', () => {
  it('conserva gastos, presupuestos y configuración sin duplicar; agrega los almacenes nuevos', async () => {
    const name = `v2-${n}`;
    // Base de datos tal como la dejaba la Fase 2 (versión 2).
    const v2 = await openDB(name, 2, {
      upgrade(database) {
        const expenses = database.createObjectStore('expenses', { keyPath: 'id' });
        for (const [index, path] of [['by-date', 'date'], ['by-category', 'categoryId'], ['by-subcategory', 'subcategoryId'], ['by-account', 'accountId'], ['by-payment-method', 'paymentMethodId']] as const) {
          expenses.createIndex(index, path);
        }
        database.createObjectStore('categories', { keyPath: 'id' });
        database.createObjectStore('accounts', { keyPath: 'id' });
        database.createObjectStore('paymentMethods', { keyPath: 'id' });
        database.createObjectStore('meta');
        database.createObjectStore('budgets', { keyPath: 'id' }).createIndex('by-category', 'categoryId');
      },
    });
    const now = '2026-01-01T00:00:00.000Z';
    for (const c of seedCategories(now)) await v2.put('categories', c);
    for (const m of seedPaymentMethods(now)) await v2.put('paymentMethods', m);
    // Cuentas tal como las sembraba la Fase 2 (sin Nu).
    const oldAccounts = seedAccounts(now).filter((a) => a.id !== 'acc-nu');
    for (const a of oldAccounts) await v2.put('accounts', a);
    for (let i = 0; i < 50; i++) await v2.put('expenses', { id: `old-${i}`, ...expenseInput({ amount: 1000 + i }), createdAt: now, updatedAt: now });
    await v2.put('budgets', { id: 'b1', categoryId: null, amount: 900000, period: 'month', active: true, createdAt: now, updatedAt: now });
    await v2.put('meta', { accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' }, 'lastUsed');
    v2.close();

    const migrated = await openAppDB(name);
    expect(migrated.version).toBe(6);
    const r = createRepositories(migrated);
    const expenses = await r.expenses.list();
    expect(expenses).toHaveLength(50);
    expect(expenses.reduce((s, e) => s + e.amount, 0)).toBe(50 * 1000 + (49 * 50) / 2);
    expect(expenses.every((e) => e.recurringId === undefined)).toBe(true);
    expect(await r.budgets.list()).toHaveLength(1);
    expect(await r.settings.getLastUsed()).toEqual({ accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' });
    expect(await r.vocabulary.list()).toEqual([]);
    expect(await r.recurring.list()).toEqual([]);
    expect(await r.categories.list()).toHaveLength(13);
    // v4: se agrega Nu al final, sin tocar las demás cuentas.
    const accounts = await r.accounts.list();
    expect(accounts).toHaveLength(oldAccounts.length + 1);
    expect(accounts.at(-1)).toMatchObject({ id: 'acc-nu', name: 'Nu', defaultPaymentMethodId: 'pm-tarjeta-credito', archived: false });
    for (const a of oldAccounts) expect(accounts.find((x) => x.id === a.id)).toEqual(a);
    migrated.close();

    // Reabrir no vuelve a migrar ni duplica nada.
    const again = await openAppDB(name);
    expect(await again.count('expenses')).toBe(50);
    expect(await again.count('categories')).toBe(13);
    expect(await again.count('accounts')).toBe(oldAccounts.length + 1);
    again.close();
  });

  it('no duplica Nu si el usuario ya tenía una cuenta equivalente', async () => {
    const name = `v3-${n}`;
    const now = '2026-01-01T00:00:00.000Z';
    const v3 = await openDB(name, 3, {
      upgrade(database) {
        for (const store of ['expenses', 'categories', 'accounts', 'paymentMethods', 'budgets', 'vocabulary', 'recurring']) database.createObjectStore(store, { keyPath: 'id' });
        database.createObjectStore('meta');
      },
    });
    await v3.put('accounts', { id: 'mine', name: 'NuBank', icon: 'wallet', archived: false, order: 0, defaultPaymentMethodId: null, createdAt: now, updatedAt: now });
    v3.close();
    const migrated = await openAppDB(name);
    expect((await migrated.getAll('accounts')).map((a) => a.name)).toEqual(['NuBank']);
    migrated.close();
  });
});