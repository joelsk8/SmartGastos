import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError, InUseError, ValidationError } from '../domain/errors';
import { expenseInput } from '../test/fixtures';
import { openAppDB, type AppDB } from './db';
import { createRepositories, type Repositories } from './index';

let dbName: string;
let db: AppDB;
let repos: Repositories;
let n = 0;

beforeEach(async () => {
  n += 1;
  dbName = `test-${n}`;
  db = await openAppDB(dbName);
  repos = createRepositories(db);
});

afterEach(() => db.close());

async function reopen() {
  db.close();
  db = await openAppDB(dbName);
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
      'Efectivo', 'Nequi', 'Daviplata', 'Bancolombia', 'Otro banco', 'Tarjeta débito', 'Tarjeta crédito',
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
    const created = await repos.accounts.create({ name: 'Nu', icon: '💳' });
    expect((await repos.accounts.list()).at(-1)?.name).toBe('Nu');
    await expect(repos.accounts.create({ name: 'nequi', icon: '' })).rejects.toBeInstanceOf(ValidationError);
    const renamed = await repos.accounts.update(created.id, { name: 'Nu Colombia', icon: '💜' });
    expect(renamed).toMatchObject({ name: 'Nu Colombia', icon: '💜' });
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
    await repos.accounts.create({ name: 'Nu', icon: '💳' });
    const backup = JSON.parse(JSON.stringify(await repos.backup.exportAll()));

    await repos.expenses.create(expenseInput({ description: 'Posterior' }));
    await repos.categories.create({ name: 'Temporal', icon: '', color: '#000000' });

    const summary = await repos.backup.importAll(backup);
    expect(summary).toEqual({ expenses: 1, categories: 13, accounts: 8, paymentMethods: 7 });
    expect((await repos.expenses.list()).map((e) => e.description)).toEqual(['Respaldado']);
    expect((await repos.categories.list()).some((c) => c.name === 'Temporal')).toBe(false);
  });

  it('no modifica nada si el respaldo es inválido', async () => {
    await repos.expenses.create(expenseInput());
    await expect(repos.backup.importAll({ app: 'Otra' })).rejects.toBeInstanceOf(DomainError);
    expect(await repos.expenses.count()).toBe(1);
  });
});
