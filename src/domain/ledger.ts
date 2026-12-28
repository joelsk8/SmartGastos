import { addDays, isInRange, parseISODate, toISODate } from './dates';
import type { Granularity } from './stats';
import type { Account, CardPayment, Collection, DateRange, ID, ISODate, MoneyRecords, Receivable } from './types';

/**
 * Balance de SmartGastos. Nada de lo que se calcula aquí se guarda: el saldo, la deuda y lo
 * pendiente por cobrar se deducen siempre de los registros, así que no pueden desincronizarse.
 * Son funciones puras sobre listas (en SQL equivalen a SUM … GROUP BY cuenta).
 */

export type FlowKind = 'expense' | 'income' | 'card-payment' | 'loan' | 'collection' | 'transfer';

/** Efecto de un registro sobre una cuenta: positivo entra dinero, negativo sale (o aumenta la deuda). */
export interface Flow {
  accountId: ID;
  amount: number;
  date: ISODate;
  kind: FlowKind;
}

/** Todos los efectos sobre las cuentas. El presupuesto no interviene: es un límite, no dinero. */
export function buildFlows(r: MoneyRecords): Flow[] {
  return [
    ...r.expenses.map((e): Flow => ({ accountId: e.accountId, amount: -e.amount, date: e.date, kind: 'expense' })),
    ...r.incomes.map((i): Flow => ({ accountId: i.accountId, amount: i.amount, date: i.date, kind: 'income' })),
    ...r.cardPayments.flatMap((p): Flow[] => [
      { accountId: p.accountId, amount: -p.amount, date: p.date, kind: 'card-payment' },
      { accountId: p.cardId, amount: p.amount, date: p.date, kind: 'card-payment' },
    ]),
    ...r.receivables.flatMap((v): Flow[] =>
      v.sourceAccountId ? [{ accountId: v.sourceAccountId, amount: -v.amount, date: v.date, kind: 'loan' }] : [],
    ),
    ...r.collections.map((c): Flow => ({ accountId: c.accountId, amount: c.amount, date: c.date, kind: 'collection' })),
    ...r.transfers.flatMap((t): Flow[] => [
      { accountId: t.fromAccountId, amount: -t.amount, date: t.date, kind: 'transfer' },
      { accountId: t.toAccountId, amount: t.amount, date: t.date, kind: 'transfer' },
    ]),
  ];
}

const total = (items: readonly { amount: number }[]) => items.reduce((sum, i) => sum + i.amount, 0);

function flowsByAccount(flows: readonly Flow[]): Map<ID, Flow[]> {
  const map = new Map<ID, Flow[]>();
  for (const flow of flows) {
    const list = map.get(flow.accountId);
    if (list) list.push(flow);
    else map.set(flow.accountId, [flow]);
  }
  return map;
}

/**
 * Movimientos que cuentan para el saldo de una cuenta, o `null` si no se puede saber.
 * - Tarjetas y cuentas con saldo indicado: todos.
 * - Cuenta sin saldo indicado: desde el día de la primera entrada de dinero. Lo gastado antes
 *   salió de dinero que la app no conoce; restarlo mostraría un saldo negativo falso.
 */
function countedFlows(account: Account, own: readonly Flow[]): readonly Flow[] | null {
  if (account.kind === 'credit' || account.initialBalance !== null) return own;
  const start = own.reduce<ISODate | null>((min, f) => (f.amount > 0 && (min === null || f.date < min) ? f.date : min), null);
  return start === null ? null : own.filter((f) => f.date >= start);
}

/** Saldo de una cuenta (negativo en tarjetas con deuda) o `null` si no se conoce. */
export function accountBalance(account: Account, flows: readonly Flow[]): number | null {
  const counted = countedFlows(account, flows.filter((f) => f.accountId === account.id));
  return counted && (account.initialBalance ?? 0) + total(counted);
}

/** Saldo inicial que hace que el saldo actual sea `current`, dados los movimientos ya registrados. */
export function initialBalanceFor(accountId: ID, current: number, flows: readonly Flow[]): number {
  return current - total(flows.filter((f) => f.accountId === accountId));
}

export interface AccountStatus {
  account: Account;
  /** `null` si no se conoce. */
  balance: number | null;
}

export interface CardStatus {
  account: Account;
  /** Deuda pendiente; negativa si hay saldo a favor. */
  debt: number;
  payments: CardPayment[];
  /** Próximo vencimiento, si la tarjeta tiene día de pago. */
  nextDue: ISODate | null;
}

export type ReceivableState = 'pending' | 'partial' | 'collected';

export const RECEIVABLE_STATE_LABELS: Record<ReceivableState, string> = {
  pending: 'Pendiente',
  partial: 'Cobro parcial',
  collected: 'Cobrado',
};

export interface ReceivableStatus {
  receivable: Receivable;
  collected: number;
  pending: number;
  state: ReceivableState;
  collections: Collection[];
}

export interface FinancialPosition {
  /** Dinero propio en cuentas con saldo conocido; `null` si no se conoce ninguno. Las tarjetas no suman. */
  available: number | null;
  assets: AccountStatus[];
  cards: CardStatus[];
  /** Deuda total de tarjetas (un saldo a favor en una no compensa la deuda de otra). */
  debt: number;
  receivables: ReceivableStatus[];
  /** Total que falta por cobrar. */
  receivable: number;
}

const newestFirst = (a: { date: string; createdAt: string }, b: { date: string; createdAt: string }) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

export function receivableStatus(receivable: Receivable, collections: readonly Collection[]): ReceivableStatus {
  const own = collections.filter((c) => c.receivableId === receivable.id).sort(newestFirst);
  const collected = total(own);
  const pending = Math.max(receivable.amount - collected, 0);
  return { receivable, collected, pending, collections: own, state: pending === 0 ? 'collected' : collected > 0 ? 'partial' : 'pending' };
}

/** Próxima fecha con ese día del mes (hoy incluido); en meses cortos, el último día. */
export function nextDueDate(dueDay: number, today: ISODate): ISODate {
  const now = parseISODate(today);
  const inMonth = (offset: number) => {
    const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0).getDate();
    return toISODate(new Date(now.getFullYear(), now.getMonth() + offset, Math.min(dueDay, last)));
  };
  const current = inMonth(0);
  return current >= today ? current : inMonth(1);
}

/** Foto completa: disponible, deudas y por cobrar. */
export function computePosition(accounts: readonly Account[], records: MoneyRecords, today: ISODate): FinancialPosition {
  const byAccount = flowsByAccount(buildFlows(records));
  const balanceOf = (a: Account) => accountBalance(a, byAccount.get(a.id) ?? []);

  const assets = accounts.filter((a) => a.kind !== 'credit').map((account) => ({ account, balance: balanceOf(account) }));
  const cards = accounts
    .filter((a) => a.kind === 'credit')
    .map((account) => ({
      account,
      debt: 0 - (balanceOf(account) ?? 0),
      payments: records.cardPayments.filter((p) => p.cardId === account.id).sort(newestFirst),
      nextDue: account.dueDay === null ? null : nextDueDate(account.dueDay, today),
    }));
  const receivables = [...records.receivables].sort(newestFirst).map((r) => receivableStatus(r, records.collections));
  const known = assets.filter((s) => s.balance !== null);

  return {
    available: known.length ? known.reduce((sum, s) => sum + (s.balance ?? 0), 0) : null,
    assets,
    cards,
    debt: cards.reduce((sum, c) => sum + Math.max(c.debt, 0), 0),
    receivables,
    receivable: receivables.reduce((sum, r) => sum + r.pending, 0),
  };
}

/** Cambio de la deuda de tarjetas en un período: compras menos pagos. */
export function debtChange(accounts: readonly Account[], records: MoneyRecords, range: DateRange): number {
  const cards = new Set(accounts.filter((a) => a.kind === 'credit').map((a) => a.id));
  const flows = buildFlows(records).filter((f) => cards.has(f.accountId) && isInRange(f.date, range));
  return 0 - total(flows);
}

export interface BalancePoint {
  key: string;
  /** Dinero disponible al cierre del día o mes; `null` en fechas futuras o sin saldo conocido. */
  balance: number | null;
}

/** Dinero disponible al cierre de cada punto de una serie (`YYYY-MM-DD` o `YYYY-MM`). */
export function balanceSeries(
  accounts: readonly Account[],
  records: MoneyRecords,
  keys: readonly string[],
  granularity: Granularity,
  today: ISODate,
): BalancePoint[] {
  const byAccount = flowsByAccount(buildFlows(records));
  let base = 0;
  let known = false;
  const daily = new Map<ISODate, number>();
  let firstKnown: ISODate | null = null;
  for (const account of accounts) {
    if (account.kind === 'credit') continue;
    const counted = countedFlows(account, byAccount.get(account.id) ?? []);
    if (!counted) continue;
    known = true;
    base += account.initialBalance ?? 0;
    for (const f of counted) {
      daily.set(f.date, (daily.get(f.date) ?? 0) + f.amount);
      if (firstKnown === null || f.date < firstKnown) firstKnown = f.date;
    }
  }
  // Antes del primer movimiento conocido no se afirma ningún saldo.
  const since = firstKnown ?? today;
  const days = [...daily.keys()].sort();
  let index = 0;
  let running = base;
  return keys.map((key) => {
    const start = granularity === 'day' ? key : `${key}-01`;
    const close = granularity === 'day' ? key : addDays(nextMonthStart(key), -1);
    for (let day = days[index]; day !== undefined && day <= close; day = days[index]) {
      running += daily.get(day) ?? 0;
      index += 1;
    }
    return { key, balance: known && start <= today && close >= since ? running : null };
  });
}

function nextMonthStart(month: string): ISODate {
  const first = parseISODate(`${month}-01`);
  return toISODate(new Date(first.getFullYear(), first.getMonth() + 1, 1));
}
