import { currentTime } from '../domain/dates';
import { DomainError, NotFoundError, ValidationError } from '../domain/errors';
import { anchorDayOf, nextOccurrence, normalizeRecurringInput, recurringToExpenseInput, validateRecurring } from '../domain/recurring';
import { newId } from '../domain/text';
import type { Catalogs, Expense, ISODate, RecurringExpense, RecurringInput } from '../domain/types';
import { validateExpense } from '../domain/validation';
import type { AppDB } from './storage';
import { abortWith } from './tx';

export class RecurringRepository {
  constructor(private readonly db: AppDB) {}

  /** Activos primero; luego por próxima fecha. */
  async list(): Promise<RecurringExpense[]> {
    const all = await this.db.getAll('recurring');
    return all.sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        a.nextDate.localeCompare(b.nextDate) ||
        a.description.localeCompare(b.description, 'es'),
    );
  }

  async get(id: string): Promise<RecurringExpense> {
    const item = await this.db.get('recurring', id);
    if (!item) throw new NotFoundError('Gasto recurrente');
    return item;
  }

  private async catalogs(): Promise<Catalogs> {
    const tx = this.db.transaction(['categories', 'accounts', 'paymentMethods']);
    const catalogs: Catalogs = {
      categories: await tx.objectStore('categories').getAll(),
      accounts: await tx.objectStore('accounts').getAll(),
      paymentMethods: await tx.objectStore('paymentMethods').getAll(),
    };
    await tx.done;
    return catalogs;
  }

  private async validate(input: RecurringInput, original: RecurringExpense | null) {
    const errors = validateRecurring(input, await this.catalogs(), original);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(raw: RecurringInput): Promise<RecurringExpense> {
    const input = normalizeRecurringInput(raw);
    await this.validate(input, null);
    const now = new Date().toISOString();
    const item: RecurringExpense = { id: newId(), ...input, anchorDay: anchorDayOf(input.nextDate), createdAt: now, updatedAt: now };
    await this.db.add('recurring', item);
    return item;
  }

  async update(id: string, raw: RecurringInput): Promise<RecurringExpense> {
    const current = await this.get(id);
    const input = normalizeRecurringInput(raw);
    await this.validate(input, current);
    // El día de referencia solo cambia si el usuario cambia la próxima fecha.
    const anchorDay = input.nextDate === current.nextDate ? current.anchorDay : anchorDayOf(input.nextDate);
    const item: RecurringExpense = { ...current, ...input, anchorDay, updatedAt: new Date().toISOString() };
    await this.db.put('recurring', item);
    return item;
  }

  async setActive(id: string, active: boolean): Promise<RecurringExpense> {
    const current = await this.get(id);
    const item = { ...current, active, updatedAt: new Date().toISOString() };
    await this.db.put('recurring', item);
    return item;
  }

  /** Elimina el recurrente. Los gastos que ya generó se conservan (siguen marcados como recurrentes). */
  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('recurring', id);
  }

  /**
   * Registra la ocurrencia `occurrence` como gasto y avanza la próxima fecha,
   * todo en una sola transacción. Para evitar duplicados (doble toque, dos
   * pestañas) solo procede si `occurrence` sigue siendo la próxima fecha y no
   * existe ya un gasto de ese recurrente en esa fecha.
   */
  async register(id: string, occurrence: ISODate, time: string = currentTime()): Promise<Expense> {
    const tx = this.db.transaction(['recurring', 'expenses', 'categories', 'accounts', 'paymentMethods'], 'readwrite');
    const recurring = await tx.objectStore('recurring').get(id);
    if (!recurring) return abortWith(tx, new NotFoundError('Gasto recurrente'));
    if (!recurring.active) return abortWith(tx, new DomainError('El gasto recurrente está desactivado'));
    const duplicated = (await tx.objectStore('expenses').index('by-recurring').getAll(id)).some((e) => e.date === occurrence);
    if (recurring.nextDate !== occurrence || duplicated) {
      return abortWith(tx, new DomainError('Este gasto recurrente ya fue registrado para esa fecha'));
    }

    const catalogs: Catalogs = {
      categories: await tx.objectStore('categories').getAll(),
      accounts: await tx.objectStore('accounts').getAll(),
      paymentMethods: await tx.objectStore('paymentMethods').getAll(),
    };
    const input = recurringToExpenseInput(recurring, occurrence, time);
    // Se aceptan elementos archivados que el recurrente ya tenía configurados.
    const errors = validateExpense(input, catalogs, { ...input, id: recurring.id, createdAt: '', updatedAt: '' });
    if (Object.keys(errors).length) return abortWith(tx, new ValidationError(errors));

    const now = new Date().toISOString();
    const expense: Expense = { id: newId(), ...input, recurringId: recurring.id, createdAt: now, updatedAt: now };
    await tx.objectStore('expenses').add(expense);
    await tx.objectStore('recurring').put({ ...recurring, nextDate: this.advance(recurring), updatedAt: now });
    await tx.done;
    return expense;
  }

  /** Omite la ocurrencia pendiente sin registrar gasto (p. ej. un mes que no se pagó). */
  async skip(id: string, occurrence: ISODate): Promise<RecurringExpense> {
    const tx = this.db.transaction(['recurring'], 'readwrite');
    const recurring = await tx.objectStore('recurring').get(id);
    if (!recurring) return abortWith(tx, new NotFoundError('Gasto recurrente'));
    if (recurring.nextDate !== occurrence) return abortWith(tx, new DomainError('Esa fecha ya no está pendiente'));
    const item = { ...recurring, nextDate: this.advance(recurring), updatedAt: new Date().toISOString() };
    await tx.objectStore('recurring').put(item);
    await tx.done;
    return item;
  }

  private advance(recurring: RecurringExpense): ISODate {
    return nextOccurrence(recurring.nextDate, recurring.frequency, recurring.anchorDay);
  }
}
