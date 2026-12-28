import { isValidISODate } from './dates';
import type { FieldErrors } from './errors';
import { formatCOP, MAX_AMOUNT } from './money';
import type { Account, AccountKind, CardPaymentInput, CollectionInput, ID, IncomeInput, IncomeType, ReceivableInput, TransferInput } from './types';
import { LIMITS } from './validation';

/** Reglas de ingresos, pagos de tarjeta, transferencias y dinero por cobrar. */

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Efectivo',
  bank: 'Banco',
  wallet: 'Billetera digital',
  credit: 'Tarjeta de crédito',
};

export const ACCOUNT_KINDS = Object.keys(ACCOUNT_KIND_LABELS) as AccountKind[];

export const INCOME_TYPE_LABELS: Record<IncomeType, string> = {
  salary: 'Sueldo',
  freelance: 'Trabajo independiente',
  sale: 'Venta',
  gift: 'Regalo',
  refund: 'Reembolso',
  interest: 'Rendimientos',
  other: 'Otro',
};

export const INCOME_TYPES = Object.keys(INCOME_TYPE_LABELS) as IncomeType[];

const clean = (text: string) => text.trim().replace(/\s+/g, ' ');

export const normalizeIncome = (i: IncomeInput): IncomeInput => ({
  amount: i.amount,
  description: clean(i.description),
  date: i.date,
  accountId: i.accountId,
  type: i.type || null,
});

export const normalizeCardPayment = (p: CardPaymentInput): CardPaymentInput => ({
  cardId: p.cardId,
  accountId: p.accountId,
  amount: p.amount,
  date: p.date,
});

export const normalizeTransfer = (t: TransferInput): TransferInput => ({
  fromAccountId: t.fromAccountId,
  toAccountId: t.toAccountId,
  amount: t.amount,
  date: t.date,
  note: clean(t.note),
});

export const normalizeReceivable = (r: ReceivableInput): ReceivableInput => ({
  person: clean(r.person),
  amount: r.amount,
  concept: clean(r.concept),
  date: r.date,
  accountId: r.accountId || null,
  sourceAccountId: r.sourceAccountId || null,
});

export const normalizeCollection = (c: CollectionInput): CollectionInput => ({
  receivableId: c.receivableId,
  accountId: c.accountId,
  amount: c.amount,
  date: c.date,
});

export function amountError(amount: number): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return 'Ingresa un valor mayor a cero';
  return amount > MAX_AMOUNT ? 'El valor es demasiado alto' : null;
}

/** Cuenta con dinero propio (no tarjeta). Una archivada solo se acepta si el registro ya la tenía. */
function assetAccountError(accounts: readonly Account[], id: ID, originalId: ID | null | undefined): string | null {
  const account = accounts.find((a) => a.id === id);
  if (!account) return 'Selecciona una cuenta';
  if (account.kind === 'credit') return 'Elige una cuenta con dinero, no una tarjeta de crédito';
  return account.archived && originalId !== id ? 'La cuenta está archivada' : null;
}

function collect(entries: Record<string, string | null>): FieldErrors {
  return Object.fromEntries(Object.entries(entries).filter((e): e is [string, string] => e[1] !== null));
}

const textError = (text: string, required: string, max: number) =>
  !text ? required : text.length > max ? `Máximo ${max} caracteres` : null;
const dateError = (date: string) => (isValidISODate(date) ? null : 'Fecha inválida');

export function validateIncome(input: IncomeInput, accounts: readonly Account[], original: IncomeInput | null = null): FieldErrors {
  return collect({
    amount: amountError(input.amount),
    description: textError(input.description, 'Escribe una descripción', LIMITS.descriptionMax),
    date: dateError(input.date),
    accountId: assetAccountError(accounts, input.accountId, original?.accountId),
    type: input.type !== null && !INCOME_TYPES.includes(input.type) ? 'Tipo de ingreso inválido' : null,
  });
}

/** `debt` es la deuda actual; sin ella (al importar) no se comprueba el tope. */
export function validateCardPayment(
  input: CardPaymentInput,
  accounts: readonly Account[],
  debt: number | null,
  original: CardPaymentInput | null = null,
): FieldErrors {
  const over = debt !== null && input.amount > debt;
  return collect({
    amount:
      amountError(input.amount) ??
      (over ? (debt > 0 ? `La deuda es de ${formatCOP(debt)}` : 'Esta tarjeta no tiene deuda pendiente') : null),
    date: dateError(input.date),
    cardId: accounts.some((a) => a.id === input.cardId && a.kind === 'credit') ? null : 'Selecciona una tarjeta de crédito',
    accountId: assetAccountError(accounts, input.accountId, original?.accountId),
  });
}

export function validateTransfer(input: TransferInput, accounts: readonly Account[], original: TransferInput | null = null): FieldErrors {
  const toCard = accounts.some((a) => a.id === input.toAccountId && a.kind === 'credit');
  return collect({
    amount: amountError(input.amount),
    date: dateError(input.date),
    fromAccountId: assetAccountError(accounts, input.fromAccountId, original?.fromAccountId),
    toAccountId: toCard
      ? 'Para pagar una tarjeta usa Registrar pago en Tarjetas y deudas'
      : (assetAccountError(accounts, input.toAccountId, original?.toAccountId) ??
        (input.toAccountId === input.fromAccountId ? 'Elige una cuenta distinta a la de origen' : null)),
    note: input.note.length > LIMITS.descriptionMax ? `Máximo ${LIMITS.descriptionMax} caracteres` : null,
  });
}

/** `collected`: lo ya cobrado; el valor no puede quedar por debajo. */
export function validateReceivable(
  input: ReceivableInput,
  accounts: readonly Account[],
  collected = 0,
  original: ReceivableInput | null = null,
): FieldErrors {
  return collect({
    person: textError(input.person, 'Escribe quién te debe', LIMITS.nameMax),
    amount: amountError(input.amount) ?? (input.amount < collected ? `Ya cobraste ${formatCOP(collected)}` : null),
    concept: textError(input.concept, 'Escribe el motivo', LIMITS.descriptionMax),
    date: dateError(input.date),
    accountId: input.accountId === null ? null : assetAccountError(accounts, input.accountId, original?.accountId),
    sourceAccountId: input.sourceAccountId === null ? null : assetAccountError(accounts, input.sourceAccountId, original?.sourceAccountId),
  });
}

/** `pending`: lo que falta por cobrar antes de este cobro. */
export function validateCollection(
  input: CollectionInput,
  accounts: readonly Account[],
  pending: number,
  original: CollectionInput | null = null,
): FieldErrors {
  return collect({
    amount:
      amountError(input.amount) ??
      (input.amount > pending ? (pending > 0 ? `Solo faltan ${formatCOP(pending)} por cobrar` : 'Ya está cobrado por completo') : null),
    date: dateError(input.date),
    accountId: assetAccountError(accounts, input.accountId, original?.accountId),
  });
}

export function isValidDueDay(day: unknown): day is number | null {
  return day === null || (typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 31);
}
