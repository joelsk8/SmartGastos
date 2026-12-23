import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { seedAccounts, seedCategories, seedPaymentMethods } from '../domain/seed';
import type { Account, Category, Expense, PaymentMethod } from '../domain/types';

export const DB_NAME = 'smartgastos';
export const DB_VERSION = 1;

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
  /** Preferencias y metadatos clave/valor. */
  meta: { key: string; value: unknown };
}

export type AppDB = IDBPDatabase<SmartGastosSchema>;

/**
 * Abre la base de datos local. Cada versión nueva agrega su bloque de
 * migración en `upgrade` (if oldVersion < N) sin modificar los anteriores.
 */
export function openAppDB(name: string = DB_NAME): Promise<AppDB> {
  return openDB<SmartGastosSchema>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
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
    },
  });
}
