import { NotFoundError, ValidationError } from '../domain/errors';
import { sortExpenses } from '../domain/filters';
import { newId } from '../domain/text';
import type { Catalogs, DateRange, Expense, ExpenseInput } from '../domain/types';
import { normalizeExpenseInput, validateExpense } from '../domain/validation';
import type { AppDB } from './db';

export class ExpenseRepository {
  constructor(private readonly db: AppDB) {}

  /** Todos los gastos, del más reciente al más antiguo. */
  async list(): Promise<Expense[]> {
    return sortExpenses(await this.db.getAll('expenses'), 'date-desc');
  }

  async listByRange(range: DateRange): Promise<Expense[]> {
    const items = await this.db.getAllFromIndex('expenses', 'by-date', IDBKeyRange.bound(range.start, range.end));
    return sortExpenses(items, 'date-desc');
  }

  async get(id: string): Promise<Expense> {
    const item = await this.db.get('expenses', id);
    if (!item) throw new NotFoundError('Gasto');
    return item;
  }

  count(): Promise<number> {
    return this.db.count('expenses');
  }

  async create(input: ExpenseInput): Promise<Expense> {
    const data = normalizeExpenseInput(input);
    await this.validate(data, null);
    const now = new Date().toISOString();
    const expense: Expense = { id: newId(), ...pick(data), createdAt: now, updatedAt: now };
    await this.db.add('expenses', expense);
    return expense;
  }

  async update(id: string, input: ExpenseInput): Promise<Expense> {
    const original = await this.get(id);
    const data = normalizeExpenseInput(input);
    await this.validate(data, original);
    const expense: Expense = { ...original, ...pick(data), updatedAt: new Date().toISOString() };
    await this.db.put('expenses', expense);
    return expense;
  }

  /** Vuelve a guardar un gasto eliminado conservando su id (para "Deshacer"). */
  async restore(expense: Expense): Promise<Expense> {
    await this.validate(normalizeExpenseInput(expense), expense);
    const restored: Expense = { ...expense, ...pick(normalizeExpenseInput(expense)) };
    await this.db.put('expenses', restored);
    return restored;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('expenses', id);
  }

  private async validate(input: ExpenseInput, original: Expense | null) {
    const tx = this.db.transaction(['categories', 'accounts', 'paymentMethods']);
    const catalogs: Catalogs = {
      categories: await tx.objectStore('categories').getAll(),
      accounts: await tx.objectStore('accounts').getAll(),
      paymentMethods: await tx.objectStore('paymentMethods').getAll(),
    };
    await tx.done;
    const errors = validateExpense(input, catalogs, original);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }
}

/** Copia solo los campos conocidos (evita guardar propiedades extra). */
function pick(input: ExpenseInput): ExpenseInput {
  return {
    amount: input.amount,
    description: input.description,
    date: input.date,
    time: input.time,
    categoryId: input.categoryId,
    subcategoryId: input.subcategoryId,
    accountId: input.accountId,
    paymentMethodId: input.paymentMethodId,
    note: input.note,
  };
}
