import { NotFoundError, ValidationError } from '../domain/errors';
import { accountBalance, buildFlows } from '../domain/ledger';
import { normalizeCardPayment, validateCardPayment } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { CardPayment, CardPaymentInput } from '../domain/types';
import type { AppDB } from './db';
import { MONEY_STORES, readMoneyRecords } from './moneyRecords';
import { abortWith } from './tx';

/** Pagos de tarjetas de crédito. La deuda no se guarda: baja porque el pago existe. */
export class CardPaymentRepository {
  constructor(private readonly db: AppDB) {}

  async list(): Promise<CardPayment[]> {
    const all = await this.db.getAll('cardPayments');
    return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  /** Comprueba la deuda y guarda en la misma transacción: un doble toque no puede pagar de más. */
  async create(raw: CardPaymentInput): Promise<CardPayment> {
    const input = normalizeCardPayment(raw);
    const tx = this.db.transaction([...MONEY_STORES, 'accounts'] as const, 'readwrite');
    const accounts = await tx.objectStore('accounts').getAll();
    const card = accounts.find((a) => a.id === input.cardId);
    const debt = card ? 0 - (accountBalance(card, buildFlows(await readMoneyRecords(tx))) ?? 0) : null;
    const errors = validateCardPayment(input, accounts, debt);
    if (Object.keys(errors).length) return abortWith(tx, new ValidationError(errors));
    const now = new Date().toISOString();
    const item: CardPayment = { id: newId(), ...input, createdAt: now, updatedAt: now };
    await tx.objectStore('cardPayments').add(item);
    await tx.done;
    return item;
  }

  /** Elimina el pago: la deuda vuelve a subir y el dinero regresa a la cuenta. */
  async remove(id: string): Promise<void> {
    if (!(await this.db.get('cardPayments', id))) throw new NotFoundError('Pago');
    await this.db.delete('cardPayments', id);
  }
}
