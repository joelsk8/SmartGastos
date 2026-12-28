import { createBackup, parseBackup, type BackupFile } from '../domain/backup';
import type { AppDB } from './storage';

export interface ImportSummary {
  expenses: number;
  categories: number;
  accounts: number;
  paymentMethods: number;
  budgets: number;
  vocabulary: number;
  recurring: number;
  incomes: number;
  cardPayments: number;
  receivables: number;
  collections: number;
  transfers: number;
}

const STORES = ['expenses', 'categories', 'accounts', 'paymentMethods', 'budgets', 'vocabulary', 'recurring', 'incomes', 'cardPayments', 'receivables', 'collections', 'transfers'] as const;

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
      incomes: await tx.objectStore('incomes').getAll(),
      cardPayments: await tx.objectStore('cardPayments').getAll(),
      receivables: await tx.objectStore('receivables').getAll(),
      collections: await tx.objectStore('collections').getAll(),
      transfers: await tx.objectStore('transfers').getAll(),
    };
    await tx.done;
    return createBackup(data);
  }

  /**
   * Reemplaza todos los datos por los del respaldo (de cualquier versión), en una sola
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
      ...data.incomes.map((i) => tx.objectStore('incomes').put(i)),
      ...data.cardPayments.map((p) => tx.objectStore('cardPayments').put(p)),
      ...data.receivables.map((r) => tx.objectStore('receivables').put(r)),
      ...data.collections.map((c) => tx.objectStore('collections').put(c)),
      ...data.transfers.map((t) => tx.objectStore('transfers').put(t)),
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
      incomes: data.incomes.length,
      cardPayments: data.cardPayments.length,
      receivables: data.receivables.length,
      collections: data.collections.length,
      transfers: data.transfers.length,
    };
  }
}
