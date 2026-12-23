import { seedAccounts, seedCategories, seedPaymentMethods } from '../domain/seed';
import type { Catalogs, Expense, ExpenseInput } from '../domain/types';

const NOW = '2026-01-01T00:00:00.000Z';

export function seedCatalogs(): Catalogs {
  return { categories: seedCategories(NOW), accounts: seedAccounts(NOW), paymentMethods: seedPaymentMethods(NOW) };
}

export function expenseInput(overrides: Partial<ExpenseInput> = {}): ExpenseInput {
  return {
    amount: 18000,
    description: 'Almuerzo',
    date: '2026-12-10',
    time: '12:30',
    categoryId: 'cat-alimentacion',
    subcategoryId: 'cat-alimentacion--almuerzo',
    accountId: 'acc-nequi',
    paymentMethodId: 'pm-pago-movil',
    note: '',
    ...overrides,
  };
}

let counter = 0;
export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  counter += 1;
  return {
    id: `e${counter}`,
    ...expenseInput(),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}
