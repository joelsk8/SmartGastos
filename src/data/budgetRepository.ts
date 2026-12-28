import { validateBudget } from '../domain/budgets';
import { NotFoundError, ValidationError } from '../domain/errors';
import { newId } from '../domain/text';
import type { Budget, BudgetInput } from '../domain/types';
import type { AppDB } from './storage';

const PERIOD_ORDER = { week: 0, month: 1, year: 2 } as const;

export class BudgetRepository {
  constructor(private readonly db: AppDB) {}

  /** Generales primero; luego por período. */
  async list(): Promise<Budget[]> {
    const all = await this.db.getAll('budgets');
    return all.sort(
      (a, b) =>
        Number(a.categoryId !== null) - Number(b.categoryId !== null) ||
        PERIOD_ORDER[a.period] - PERIOD_ORDER[b.period] ||
        a.createdAt.localeCompare(b.createdAt),
    );
  }

  async get(id: string): Promise<Budget> {
    const budget = await this.db.get('budgets', id);
    if (!budget) throw new NotFoundError('Presupuesto');
    return budget;
  }

  private async validate(input: BudgetInput, selfId: string | null) {
    const [categories, existing] = await Promise.all([this.db.getAll('categories'), this.db.getAll('budgets')]);
    const errors = validateBudget(input, categories, existing, selfId);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(input: BudgetInput): Promise<Budget> {
    await this.validate(input, null);
    const now = new Date().toISOString();
    const budget: Budget = { id: newId(), ...pick(input), createdAt: now, updatedAt: now };
    await this.db.add('budgets', budget);
    return budget;
  }

  async update(id: string, input: BudgetInput): Promise<Budget> {
    const current = await this.get(id);
    await this.validate(input, id);
    const budget: Budget = { ...current, ...pick(input), updatedAt: new Date().toISOString() };
    await this.db.put('budgets', budget);
    return budget;
  }

  async setActive(id: string, active: boolean): Promise<Budget> {
    const current = await this.get(id);
    const budget = { ...current, active, updatedAt: new Date().toISOString() };
    await this.db.put('budgets', budget);
    return budget;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('budgets', id);
  }
}

function pick(input: BudgetInput): BudgetInput {
  return { categoryId: input.categoryId, amount: input.amount, period: input.period, active: input.active };
}
