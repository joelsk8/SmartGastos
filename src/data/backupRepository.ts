import { createBackup, parseBackup, type BackupFile } from '../domain/backup';
import type { AppDB } from './db';

export interface ImportSummary {
  expenses: number;
  categories: number;
  accounts: number;
  paymentMethods: number;
  budgets: number;
  vocabulary: number;
  recurring: number;
}

const STORES = ['expenses', 'categories', 'accounts', 'paymentMethods', 'budgets', 'vocabulary', 'recurring'] as const;

export class BackupRepository {
  constructor(private readonly db: AppDB) {}

  async exportAll(): Promise<BackupFile> {
    const tx = this.db.transaction(STORES);
    const data = {
      categories: await tx.objectStore('categories').getAll(),
      accounts: await tx.objectStore('accounts').getAll(),
      paymentMethods: await tx.objectStore('paymentMethods').getAll(),
      expenses: await tx.objectStore('expenses').getAll(),
      budgets: await tx.objectStore('budgets').getAll(),
      vocabulary: await tx.objectStore('vocabulary').getAll(),
      recurring: await tx.objectStore('recurring').getAll(),
    };
    await tx.done;
    return createBackup(data);
  }

  /**
   * Reemplaza todos los datos por los del respaldo (v1, v2 o v3), en una sola
   * transacción: si algo falla, no se modifica nada.
   */
  async importAll(raw: unknown): Promise<ImportSummary> {
    const { data } = parseBackup(raw);
    const tx = this.db.transaction(STORES, 'readwrite');
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    await Promise.all([
      ...data.categories.map((c) => tx.objectStore('categories').put(c)),
      ...data.accounts.map((a) => tx.objectStore('accounts').put(a)),
      ...data.paymentMethods.map((m) => tx.objectStore('paymentMethods').put(m)),
      ...data.expenses.map((e) => tx.objectStore('expenses').put(e)),
      ...data.budgets.map((b) => tx.objectStore('budgets').put(b)),
      ...data.vocabulary.map((t) => tx.objectStore('vocabulary').put(t)),
      ...data.recurring.map((r) => tx.objectStore('recurring').put(r)),
    ]);
    await tx.done;
    return {
      expenses: data.expenses.length,
      categories: data.categories.length,
      accounts: data.accounts.length,
      paymentMethods: data.paymentMethods.length,
      budgets: data.budgets.length,
      vocabulary: data.vocabulary.length,
      recurring: data.recurring.length,
    };
  }
}
