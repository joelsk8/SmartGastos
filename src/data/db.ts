import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { SEED_ACCOUNT_DEFAULT_METHOD, seedAccounts, seedCategories, seedPaymentMethods } from '../domain/seed';
import type { Account, Budget, Category, Expense, PaymentMethod } from '../domain/types';

export const DB_NAME = 'smartgastos';
export const DB_VERSION = 2;

export interface SmartGastosSchema extends DBSchema {
  expenses: {
    key: string;
    value: Expense;
    indexes: {
      'by-date': string;
      'by-category': string;
      'by-subcategory': string;
      'by-account': string;
      'by-payment-method': string;
    };
  };
  categories: { key: string; value: Category };
  accounts: { key: string; value: Account };
  paymentMethods: { key: string; value: PaymentMethod };
  /** v2: presupuestos por categoría (o general) y período. */
  budgets: { key: string; value: Budget; indexes: { 'by-category': string } };
  /** Preferencias y metadatos clave/valor. */
  meta: { key: string; value: unknown };
}

export type AppDB = IDBPDatabase<SmartGastosSchema>;
type UpgradeTx = IDBPTransaction<SmartGastosSchema, StoreNames<SmartGastosSchema>[], 'versionchange'>;

/** v1: almacenes base y datos iniciales. */
function migrateV1(db: AppDB, tx: UpgradeTx) {
  const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
  expenses.createIndex('by-date', 'date');
  expenses.createIndex('by-category', 'categoryId');
  expenses.createIndex('by-subcategory', 'subcategoryId');
  expenses.createIndex('by-account', 'accountId');
  expenses.createIndex('by-payment-method', 'paymentMethodId');
  db.createObjectStore('categories', { keyPath: 'id' });
  db.createObjectStore('accounts', { keyPath: 'id' });
  db.createObjectStore('paymentMethods', { keyPath: 'id' });
  db.createObjectStore('meta');

  const now = new Date().toISOString();
  for (const c of seedCategories(now)) void tx.objectStore('categories').put(c);
  for (const a of seedAccounts(now)) void tx.objectStore('accounts').put(a);
  for (const m of seedPaymentMethods(now)) void tx.objectStore('paymentMethods').put(m);
}

/** v2: presupuestos y método de pago por defecto en las cuentas existentes. */
async function migrateV2(db: AppDB, tx: UpgradeTx) {
  const budgets = db.createObjectStore('budgets', { keyPath: 'id' });
  budgets.createIndex('by-category', 'categoryId');

  const methods = new Set(await tx.objectStore('paymentMethods').getAllKeys());
  const accounts = tx.objectStore('accounts');
  for (const account of await accounts.getAll()) {
    if (account.defaultPaymentMethodId !== undefined) continue;
    const seeded = SEED_ACCOUNT_DEFAULT_METHOD[account.id];
    await accounts.put({ ...account, defaultPaymentMethodId: seeded && methods.has(seeded) ? seeded : null });
  }
}

/**
 * Abre la base de datos local. Cada versión nueva agrega su función de
 * migración y se encadena aquí sin modificar las anteriores.
 */
export function openAppDB(name: string = DB_NAME): Promise<AppDB> {
  return openDB<SmartGastosSchema>(name, DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) migrateV1(db, tx);
      if (oldVersion < 2) await migrateV2(db, tx);
    },
  });
}
