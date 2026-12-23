import { BackupRepository } from './backupRepository';
import { BudgetRepository } from './budgetRepository';
import { CatalogRepository } from './catalogRepository';
import { CategoryRepository } from './categoryRepository';
import { openAppDB, type AppDB } from './db';
import { ExpenseRepository } from './expenseRepository';
import { SettingsRepository } from './settingsRepository';

export interface Repositories {
  expenses: ExpenseRepository;
  categories: CategoryRepository;
  accounts: CatalogRepository<'accounts'>;
  paymentMethods: CatalogRepository<'paymentMethods'>;
  budgets: BudgetRepository;
  settings: SettingsRepository;
  backup: BackupRepository;
}

export function createRepositories(db: AppDB): Repositories {
  return {
    expenses: new ExpenseRepository(db),
    categories: new CategoryRepository(db),
    accounts: new CatalogRepository(db, 'accounts'),
    paymentMethods: new CatalogRepository(db, 'paymentMethods'),
    budgets: new BudgetRepository(db),
    settings: new SettingsRepository(db),
    backup: new BackupRepository(db),
  };
}

export async function openRepositories(dbName?: string): Promise<Repositories> {
  return createRepositories(await openAppDB(dbName));
}
