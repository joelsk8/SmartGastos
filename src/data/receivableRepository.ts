import { NotFoundError, ValidationError } from '../domain/errors';
import { receivableStatus } from '../domain/ledger';
import { normalizeCollection, normalizeReceivable, validateCollection, validateReceivable } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { Collection, CollectionInput, Receivable, ReceivableInput } from '../domain/types';
import type { AppDB } from './storage';
import { abortWith } from './tx';

/** Dinero por cobrar y sus cobros. El estado (pendiente, parcial, cobrado) se deduce de los cobros. */
export class ReceivableRepository {
  constructor(private readonly db: AppDB) {}

  list(): Promise<Receivable[]> {
    return this.db.getAll('receivables');
  }

  listCollections(): Promise<Collection[]> {
    return this.db.getAll('collections');
  }

  async create(raw: ReceivableInput): Promise<Receivable> {
    const input = normalizeReceivable(raw);
    const errors = validateReceivable(input, await this.db.getAll('accounts'));
    if (Object.keys(errors).length) throw new ValidationError(errors);
    const now = new Date().toISOString();
    const item: Receivable = { id: newId(), ...input, createdAt: now, updatedAt: now };
    await this.db.add('receivables', item);
    return item;
  }

  async update(id: string, raw: ReceivableInput): Promise<Receivable> {
    const input = normalizeReceivable(raw);
    const tx = this.db.transaction(['receivables', 'collections', 'accounts'], 'readwrite');
    const current = await tx.objectStore('receivables').get(id);
    if (!current) return abortWith(tx, new NotFoundError('Dinero por cobrar'));
    const { collected } = receivableStatus(current, await tx.objectStore('collections').index('by-receivable').getAll(id));
    const errors = validateReceivable(input, await tx.objectStore('accounts').getAll(), collected, current);
    if (Object.keys(errors).length) return abortWith(tx, new ValidationError(errors));
    const item: Receivable = { ...current, ...input, updatedAt: new Date().toISOString() };
    await tx.objectStore('receivables').put(item);
    await tx.done;
    return item;
  }

  /** Elimina el registro y sus cobros en una sola transacción. */
  async remove(id: string): Promise<void> {
    const tx = this.db.transaction(['receivables', 'collections'], 'readwrite');
    if (!(await tx.objectStore('receivables').get(id))) return abortWith(tx, new NotFoundError('Dinero por cobrar'));
    const collections = tx.objectStore('collections');
    for (const key of await collections.index('by-receivable').getAllKeys(id)) await collections.delete(key);
    await tx.objectStore('receivables').delete(id);
    await tx.done;
  }

  /** Registra un cobro; comprueba lo pendiente en la misma transacción para no cobrar de más. */
  async collect(raw: CollectionInput): Promise<Collection> {
    const input = normalizeCollection(raw);
    const tx = this.db.transaction(['receivables', 'collections', 'accounts'], 'readwrite');
    const receivable = await tx.objectStore('receivables').get(input.receivableId);
    if (!receivable) return abortWith(tx, new NotFoundError('Dinero por cobrar'));
    const { pending } = receivableStatus(receivable, await tx.objectStore('collections').index('by-receivable').getAll(receivable.id));
    const errors = validateCollection(input, await tx.objectStore('accounts').getAll(), pending);
    if (Object.keys(errors).length) return abortWith(tx, new ValidationError(errors));
    const now = new Date().toISOString();
    const item: Collection = { id: newId(), ...input, createdAt: now, updatedAt: now };
    await tx.objectStore('collections').add(item);
    await tx.done;
    return item;
  }

  /** Elimina un cobro: vuelve a quedar pendiente y el dinero sale de la cuenta. */
  async removeCollection(id: string): Promise<void> {
    if (!(await this.db.get('collections', id))) throw new NotFoundError('Cobro');
    await this.db.delete('collections', id);
  }
}
