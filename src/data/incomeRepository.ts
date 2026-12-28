import { NotFoundError, ValidationError } from '../domain/errors';
import { normalizeIncome, validateIncome } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { Income, IncomeInput } from '../domain/types';
import type { AppDB } from './storage';

export class IncomeRepository {
  constructor(private readonly db: AppDB) {}

  /** Del más reciente al más antiguo. */
  async list(): Promise<Income[]> {
    const all = await this.db.getAll('incomes');
    return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string): Promise<Income> {
    const item = await this.db.get('incomes', id);
    if (!item) throw new NotFoundError('Ingreso');
    return item;
  }

  private async validate(input: IncomeInput, original: Income | null) {
    const errors = validateIncome(input, await this.db.getAll('accounts'), original);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(raw: IncomeInput): Promise<Income> {
    const input = normalizeIncome(raw);
    await this.validate(input, null);
    const now = new Date().toISOString();
    const item: Income = { id: newId(), ...input, createdAt: now, updatedAt: now };
    await this.db.add('incomes', item);
    return item;
  }

  async update(id: string, raw: IncomeInput): Promise<Income> {
    const current = await this.get(id);
    const input = normalizeIncome(raw);
    await this.validate(input, current);
    const item: Income = { ...current, ...input, updatedAt: new Date().toISOString() };
    await this.db.put('incomes', item);
    return item;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('incomes', id);
  }
}
