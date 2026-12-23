import { BackupRepository } from './backupRepository';
import { CatalogRepository } from './catalogRepository';
import { CategoryRepository } from './categoryRepository';
import { openAppDB, type AppDB } from './db';
import { ExpenseRepository } from './expenseRepository';
import { SettingsRepository } from './settingsRepository';

export interface Repositories {
  expenses: ExpenseRepository;
  categories: CategoryRepository;
  accounts: CatalogRepository;
  paymentMethods: CatalogRepository;
  settings: SettingsRepository;
  backup: BackupRepository;
}

export function createRepositories(db: AppDB): Repositories {
  return {
    expenses: new ExpenseRepository(db),
    categories: new CategoryRepository(db),
    accounts: new CatalogRepository(db, 'accounts'),
    paymentMethods: new CatalogRepository(db, 'paymentMethods'),
    settings: new SettingsRepository(db),
    backup: new BackupRepository(db),
  };
}

export async function openRepositories(dbName?: string): Promise<Repositories> {
  return createRepositories(await openAppDB(dbName));
}
