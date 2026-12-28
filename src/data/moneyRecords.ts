import type { StoreNames } from 'idb';
import type { ID, MoneyRecords } from '../domain/types';
import type { AppDB, SmartGastosSchema } from './storage';

/** Almacenes que mueven dinero o deuda: los que necesita el balance (domain/ledger). */
export const MONEY_STORES = ['expenses', 'incomes', 'cardPayments', 'receivables', 'collections', 'transfers'] as const satisfies StoreNames<SmartGastosSchema>[];

type MoneyStore = (typeof MONEY_STORES)[number];

/** Transacción (de lectura o escritura) que incluye los almacenes de dinero. */
interface MoneyTx {
  objectStore<S extends MoneyStore>(name: S): { getAll(): Promise<SmartGastosSchema[S]['value'][]> };
}

/** Lee los registros dentro de la transacción recibida, para validar y escribir sobre los mismos datos. */
export async function readMoneyRecords(tx: MoneyTx): Promise<MoneyRecords> {
  const [expenses, incomes, cardPayments, receivables, collections, transfers] = await Promise.all([
    tx.objectStore('expenses').getAll(),
    tx.objectStore('incomes').getAll(),
    tx.objectStore('cardPayments').getAll(),
    tx.objectStore('receivables').getAll(),
    tx.objectStore('collections').getAll(),
    tx.objectStore('transfers').getAll(),
  ]);
  return { expenses, incomes, cardPayments, receivables, collections, transfers };
}

export function loadMoneyRecords(db: AppDB): Promise<MoneyRecords> {
  return readMoneyRecords(db.transaction(MONEY_STORES) as unknown as MoneyTx);
}

/** Registros (sin contar gastos) que usan la cuenta como dinero propio o como tarjeta. */
export function countAccountUsage(r: MoneyRecords, id: ID): { asAsset: number; asCard: number } {
  return {
    asAsset:
      r.incomes.filter((i) => i.accountId === id).length +
      r.cardPayments.filter((p) => p.accountId === id).length +
      r.receivables.filter((v) => v.accountId === id || v.sourceAccountId === id).length +
      r.collections.filter((c) => c.accountId === id).length +
      r.transfers.filter((t) => t.fromAccountId === id || t.toAccountId === id).length,
    asCard: r.cardPayments.filter((p) => p.cardId === id).length,
  };
}
