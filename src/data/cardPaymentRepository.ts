import { DomainError, NotFoundError, ValidationError } from '../domain/errors';
import { accountBalance, buildFlows } from '../domain/ledger';
import { normalizeCardPayment, validateCardPayment } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { CardPayment, CardPaymentInput, ID } from '../domain/types';
import type { AppDB } from './storage';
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

  /**
   * Une dos cuentas que son la misma tarjeta: `toId` recibe las compras, recurrentes, pagos y la deuda
   * previa de `fromId`, que se elimina. No se pierde ni se duplica ningún registro: la deuda total no cambia.
   */
  async mergeCards(fromId: ID, toId: ID): Promise<void> {
    const tx = this.db.transaction(['accounts', 'expenses', 'recurring', 'cardPayments'], 'readwrite');
    const accounts = tx.objectStore('accounts');
    const [from, to] = await Promise.all([accounts.get(fromId), accounts.get(toId)]);
    if (!from || !to) return abortWith(tx, new NotFoundError('Tarjeta'));
    if (fromId === toId || from.kind !== 'credit' || to.kind !== 'credit') {
      return abortWith(tx, new DomainError('Solo se pueden unir dos tarjetas de crédito distintas'));
    }
    const updatedAt = new Date().toISOString();
    for (const e of await tx.objectStore('expenses').getAll()) {
      if (e.accountId === fromId) await tx.objectStore('expenses').put({ ...e, accountId: toId, updatedAt });
    }
    for (const r of await tx.objectStore('recurring').getAll()) {
      if (r.accountId === fromId) await tx.objectStore('recurring').put({ ...r, accountId: toId, updatedAt });
    }
    for (const p of await tx.objectStore('cardPayments').getAll()) {
      if (p.cardId === fromId) await tx.objectStore('cardPayments').put({ ...p, cardId: toId, updatedAt });
    }
    const initialBalance = from.initialBalance === null && to.initialBalance === null ? null : (from.initialBalance ?? 0) + (to.initialBalance ?? 0);
    await accounts.put({ ...to, initialBalance, dueDay: to.dueDay ?? from.dueDay, updatedAt });
    await accounts.delete(fromId);
    await tx.done;
  }

  /** Elimina el pago: la deuda vuelve a subir y el dinero regresa a la cuenta. */
  async remove(id: string): Promise<void> {
    if (!(await this.db.get('cardPayments', id))) throw new NotFoundError('Pago');
    await this.db.delete('cardPayments', id);
  }
}
