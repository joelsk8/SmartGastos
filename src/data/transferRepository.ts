import { NotFoundError, ValidationError } from '../domain/errors';
import { normalizeTransfer, validateTransfer } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { Transfer, TransferInput } from '../domain/types';
import type { AppDB } from './storage';

/** Transferencias entre cuentas propias. Un solo registro mueve ambos saldos (ver domain/ledger). */
export class TransferRepository {
  constructor(private readonly db: AppDB) {}

  /** De la más reciente a la más antigua. */
  async list(): Promise<Transfer[]> {
    const all = await this.db.getAll('transfers');
    return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string): Promise<Transfer> {
    const item = await this.db.get('transfers', id);
    if (!item) throw new NotFoundError('Transferencia');
    return item;
  }

  private async validate(input: TransferInput, original: Transfer | null) {
    const errors = validateTransfer(input, await this.db.getAll('accounts'), original);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(raw: TransferInput): Promise<Transfer> {
    const input = normalizeTransfer(raw);
    await this.validate(input, null);
    const now = new Date().toISOString();
    const item: Transfer = { id: newId(), ...input, createdAt: now, updatedAt: now };
    await this.db.add('transfers', item);
    return item;
  }

  async update(id: string, raw: TransferInput): Promise<Transfer> {
    const current = await this.get(id);
    const input = normalizeTransfer(raw);
    await this.validate(input, current);
    const item: Transfer = { ...current, ...input, updatedAt: new Date().toISOString() };
    await this.db.put('transfers', item);
    return item;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('transfers', id);
  }
}
