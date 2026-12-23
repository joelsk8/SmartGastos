import { BackupRepository } from './backupRepository';
import { BudgetRepository } from './budgetRepository';
import { CatalogRepository } from './catalogRepository';
import { CategoryRepository } from './categoryRepository';
import { openAppDB, type AppDB } from './db';
import { ExpenseRepository } from './expenseRepository';
import { RecurringRepository } from './recurringRepository';
import { SettingsRepository } from './settingsRepository';
import { VocabularyRepository } from './vocabularyRepository';

export interface Repositories {
  expenses: ExpenseRepository;
  categories: CategoryRepository;
  accounts: CatalogRepository<'accounts'>;
  paymentMethods: CatalogRepository<'paymentMethods'>;
  budgets: BudgetRepository;
  vocabulary: VocabularyRepository;
  recurring: RecurringRepository;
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
    vocabulary: new VocabularyRepository(db),
    recurring: new RecurringRepository(db),
    settings: new SettingsRepository(db),
    backup: new BackupRepository(db),
  };
}

export async function openRepositories(dbName?: string): Promise<Repositories> {
  return createRepositories(await openAppDB(dbName));
}
