import { BackupRepository } from './backupRepository';
import { BudgetRepository } from './budgetRepository';
import { CardPaymentRepository } from './cardPaymentRepository';
import { CatalogRepository, type CatalogStoreName } from './catalogRepository';
import { CategoryRepository } from './categoryRepository';
import { openAppDB, type AppDB } from './db';
import { ExpenseRepository } from './expenseRepository';
import { IncomeRepository } from './incomeRepository';
import { ReceivableRepository } from './receivableRepository';
import { RecurringRepository } from './recurringRepository';
import { SettingsRepository } from './settingsRepository';
import { TransferRepository } from './transferRepository';
import { VocabularyRepository } from './vocabularyRepository';

/**
 * Contrato público de un repositorio, sin su implementación. La interfaz solo depende de esto:
 * para usar SQLite (Capacitor) basta otra función `createRepositories` que cumpla `Repositories`;
 * las reglas y los cálculos viven en domain/ y no cambian.
 */
type Port<T> = { [K in keyof T]: T[K] };

export type CatalogPort<S extends CatalogStoreName = CatalogStoreName> = Port<CatalogRepository<S>>;

export interface Repositories {
  expenses: Port<ExpenseRepository>;
  categories: Port<CategoryRepository>;
  accounts: CatalogPort<'accounts'>;
  paymentMethods: CatalogPort<'paymentMethods'>;
  budgets: Port<BudgetRepository>;
  vocabulary: Port<VocabularyRepository>;
  recurring: Port<RecurringRepository>;
  incomes: Port<IncomeRepository>;
  cardPayments: Port<CardPaymentRepository>;
  receivables: Port<ReceivableRepository>;
  transfers: Port<TransferRepository>;
  settings: Port<SettingsRepository>;
  backup: Port<BackupRepository>;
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
    incomes: new IncomeRepository(db),
    cardPayments: new CardPaymentRepository(db),
    receivables: new ReceivableRepository(db),
    transfers: new TransferRepository(db),
    settings: new SettingsRepository(db),
    backup: new BackupRepository(db),
  };
}

export async function openRepositories(dbName?: string): Promise<Repositories> {
  return createRepositories(await openAppDB(dbName));
}
