import { validateBudget } from './budgets';
import { anchorDayOf, RECURRING_FREQUENCIES, validateRecurring } from './recurring';
import { DomainError } from './errors';
import { isValidColor, validateExpense } from './validation';
import { isValidISODate } from './dates';
import { receivableStatus } from './ledger';
import { MAX_AMOUNT } from './money';
import { ACCOUNT_KINDS, isValidDueDay, validateCardPayment, validateCollection, validateIncome, validateReceivable, validateTransfer } from './moneyRecords';
import { redundantGenericCards, upgradeAccount, type StoredAccount } from './seed';
import type {
  Account,
  Budget,
  BudgetPeriod,
  CardPayment,
  Catalogs,
  Category,
  CatalogEntry,
  Collection,
  Expense,
  Income,
  PaymentMethod,
  Receivable,
  RecurringExpense,
  RecurringFrequency,
  Transfer,
  VocabularyTerm,
} from './types';
import { normalizeTerm, validateVocabulary } from './vocabulary';

export const BACKUP_APP = 'SmartGastos';
/**
 * v1: Fase 1. v2: presupuestos y método por defecto de las cuentas.
 * v3: vocabulario personal, gastos recurrentes y origen recurrente del gasto.
 * v4: ingresos, pagos de tarjeta, por cobrar, cobros y tipo/saldo de las cuentas.
 * v5: transferencias y tipo detallado de las cuentas (efectivo, banco, billetera, tarjeta).
 */
export const BACKUP_SCHEMA_VERSION = 5;

export interface BackupData {
  categories: Category[];
  accounts: Account[];
  paymentMethods: PaymentMethod[];
  expenses: Expense[];
  budgets: Budget[];
  vocabulary: VocabularyTerm[];
  recurring: RecurringExpense[];
  incomes: Income[];
  cardPayments: CardPayment[];
  receivables: Receivable[];
  collections: Collection[];
  transfers: Transfer[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: BackupData;
}

export function createBackup(data: BackupData, now: Date = new Date()): BackupFile {
  return { app: BACKUP_APP, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}

/** El saldo inicial compensa los movimientos ya registrados, así que puede superar el tope de un solo valor. */
const MAX_INITIAL_BALANCE = MAX_AMOUNT * 1000;

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';

function fail(message: string): never {
  throw new DomainError(`Respaldo inválido: ${message}`);
}

function requireArray(obj: Json, key: string): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value)) fail(`falta la lista "${key}"`);
  return value;
}

function checkUniqueIds(items: Array<{ id: string }>, label: string) {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) fail(`id repetido en ${label}: ${item.id}`);
    ids.add(item.id);
  }
}

function parseAudit(raw: Json, label: string) {
  if (!isString(raw.createdAt) || !isString(raw.updatedAt)) fail(`fechas de auditoría inválidas en ${label}`);
  return { createdAt: raw.createdAt, updatedAt: raw.updatedAt };
}

function parseCatalogEntry(raw: unknown, label: string): CatalogEntry {
  if (!isObject(raw) || !isString(raw.id) || !isString(raw.name) || !raw.name.trim()) fail(`elemento inválido en ${label}`);
  return {
    id: raw.id,
    name: raw.name,
    icon: isString(raw.icon) ? raw.icon : '',
    archived: raw.archived === true,
    order: typeof raw.order === 'number' ? raw.order : 0,
    ...parseAudit(raw, label),
  };
}

function parseCategory(raw: unknown): Category {
  const base = parseCatalogEntry(raw, 'categorías');
  const obj = raw as Json;
  if (!isString(obj.color) || !isValidColor(obj.color)) fail(`color inválido en la categoría "${base.name}"`);
  const subs = requireArray(obj, 'subcategories').map((s) => {
    if (!isObject(s) || !isString(s.id) || !isString(s.name) || !s.name.trim()) {
      fail(`subcategoría inválida en "${base.name}"`);
    }
    return { id: s.id, name: s.name, archived: s.archived === true };
  });
  return { ...base, color: obj.color, subcategories: subs };
}

function parseAccount(raw: unknown, methodIds: ReadonlySet<string>): Account {
  const base = parseCatalogEntry(raw, 'cuentas');
  const value = (raw as Json).defaultPaymentMethodId;
  if (value !== undefined && value !== null && (!isString(value) || !methodIds.has(value))) {
    fail(`método por defecto inválido en la cuenta "${base.name}"`);
  }
  const { kind, initialBalance = null, dueDay = null } = raw as Json;
  if (kind !== undefined && kind !== 'asset' && !(ACCOUNT_KINDS as unknown[]).includes(kind)) fail(`tipo inválido en la cuenta "${base.name}"`);
  if (initialBalance !== null && (!Number.isInteger(initialBalance) || Math.abs(initialBalance as number) > MAX_INITIAL_BALANCE)) {
    fail(`saldo inválido en la cuenta "${base.name}"`);
  }
  if (!isValidDueDay(dueDay)) fail(`día de pago inválido en la cuenta "${base.name}"`);
  // Antes de v4 no hay tipo y en v4 el dinero propio era 'asset': se deduce igual que al migrar la base.
  return upgradeAccount({
    ...base,
    defaultPaymentMethodId: (value as string | null | undefined) ?? null,
    kind: kind as StoredAccount['kind'],
    initialBalance: initialBalance as number | null,
    dueDay,
  });
}

function parseBudget(raw: unknown): Budget {
  if (!isObject(raw) || !isString(raw.id)) fail('presupuesto sin id');
  if (raw.categoryId !== null && !isString(raw.categoryId)) fail(`categoría inválida en el presupuesto ${raw.id}`);
  if (typeof raw.amount !== 'number' || !isString(raw.period)) fail(`datos inválidos en el presupuesto ${raw.id}`);
  return {
    id: raw.id,
    categoryId: raw.categoryId as string | null,
    amount: raw.amount,
    period: raw.period as BudgetPeriod,
    active: raw.active !== false,
    ...parseAudit(raw, `el presupuesto ${raw.id}`),
  };
}

function parseExpense(raw: unknown): Expense {
  if (!isObject(raw) || !isString(raw.id)) fail('gasto sin id');
  const fields = ['description', 'date', 'time', 'categoryId', 'accountId', 'paymentMethodId', 'note'] as const;
  for (const f of fields) if (!isString(raw[f])) fail(`campo "${f}" inválido en el gasto ${raw.id}`);
  if (typeof raw.amount !== 'number') fail(`valor inválido en el gasto ${raw.id}`);
  if (raw.subcategoryId !== null && !isString(raw.subcategoryId)) fail(`subcategoría inválida en el gasto ${raw.id}`);
  return {
    id: raw.id,
    amount: raw.amount,
    description: raw.description as string,
    date: raw.date as string,
    time: raw.time as string,
    categoryId: raw.categoryId as string,
    subcategoryId: (raw.subcategoryId as string | null) ?? null,
    accountId: raw.accountId as string,
    paymentMethodId: raw.paymentMethodId as string,
    note: raw.note as string,
    ...(isString(raw.recurringId) && raw.recurringId ? { recurringId: raw.recurringId } : {}),
    ...parseAudit(raw, `el gasto ${raw.id}`),
  };
}

function parseVocabularyTerm(raw: unknown): VocabularyTerm {
  if (!isObject(raw) || !isString(raw.id) || !isString(raw.term) || !isString(raw.categoryId)) fail('término de vocabulario inválido');
  if (raw.subcategoryId !== null && raw.subcategoryId !== undefined && !isString(raw.subcategoryId)) {
    fail(`subcategoría inválida en el término "${raw.term}"`);
  }
  return {
    id: raw.id,
    term: raw.term.trim(),
    // La clave se recalcula: no se confía en la del archivo.
    normalized: normalizeTerm(raw.term),
    categoryId: raw.categoryId,
    subcategoryId: (raw.subcategoryId as string | null | undefined) ?? null,
    ...parseAudit(raw, `el término "${raw.term}"`),
  };
}

function parseRecurring(raw: unknown): RecurringExpense {
  if (!isObject(raw) || !isString(raw.id)) fail('gasto recurrente sin id');
  const fields = ['description', 'categoryId', 'accountId', 'paymentMethodId', 'frequency', 'nextDate'] as const;
  for (const f of fields) if (!isString(raw[f])) fail(`campo "${f}" inválido en el recurrente ${raw.id}`);
  if (typeof raw.amount !== 'number') fail(`valor inválido en el recurrente ${raw.id}`);
  if (raw.subcategoryId !== null && raw.subcategoryId !== undefined && !isString(raw.subcategoryId)) {
    fail(`subcategoría inválida en el recurrente ${raw.id}`);
  }
  const nextDate = raw.nextDate as string;
  if (!isValidISODate(nextDate)) fail(`fecha inválida en el recurrente ${raw.id}`);
  if (!RECURRING_FREQUENCIES.includes(raw.frequency as RecurringFrequency)) fail(`frecuencia inválida en el recurrente ${raw.id}`);
  const anchor = raw.anchorDay;
  return {
    id: raw.id,
    description: raw.description as string,
    amount: raw.amount,
    categoryId: raw.categoryId as string,
    subcategoryId: (raw.subcategoryId as string | null | undefined) ?? null,
    accountId: raw.accountId as string,
    paymentMethodId: raw.paymentMethodId as string,
    frequency: raw.frequency as RecurringFrequency,
    nextDate,
    anchorDay: typeof anchor === 'number' && Number.isInteger(anchor) && anchor >= 1 && anchor <= 31 ? anchor : anchorDayOf(nextDate),
    active: raw.active !== false,
    ...parseAudit(raw, `el recurrente ${raw.id}`),
  };
}

/** Lee un registro v4: comprueba tipos básicos; las reglas de negocio se validan después. */
function parseRecord(raw: unknown, label: string, texts: readonly string[], optionalTexts: readonly string[] = []): Json & { id: string } {
  if (!isObject(raw) || !isString(raw.id)) fail(`${label} sin id`);
  for (const f of texts) if (!isString(raw[f])) fail(`campo "${f}" inválido en ${label} ${raw.id}`);
  for (const f of optionalTexts) if (raw[f] !== null && raw[f] !== undefined && !isString(raw[f])) fail(`campo "${f}" inválido en ${label} ${raw.id}`);
  if (typeof raw.amount !== 'number') fail(`valor inválido en ${label} ${raw.id}`);
  const fields = Object.fromEntries([...texts, ...optionalTexts, 'amount'].map((f) => [f, raw[f] ?? null]));
  return { id: raw.id, ...fields, ...parseAudit(raw, `${label} ${raw.id}`) };
}

function checkErrors(label: string, errors: Record<string, string>) {
  const first = Object.values(errors)[0];
  if (first) fail(`${label}: ${first}`);
}

/** Ingresos, pagos de tarjeta, por cobrar y cobros (v4). El propio registro es el original: acepta cuentas archivadas. */
function parseMoneyRecords(data: Json, accounts: readonly Account[]) {
  const incomes = requireArray(data, 'incomes').map(
    (r) => parseRecord(r, 'el ingreso', ['description', 'date', 'accountId'], ['type']) as unknown as Income,
  );
  const cardPayments = requireArray(data, 'cardPayments').map(
    (r) => parseRecord(r, 'el pago de tarjeta', ['cardId', 'accountId', 'date']) as unknown as CardPayment,
  );
  const receivables = requireArray(data, 'receivables').map(
    (r) => parseRecord(r, 'el dinero por cobrar', ['person', 'concept', 'date'], ['accountId', 'sourceAccountId']) as unknown as Receivable,
  );
  const collections = requireArray(data, 'collections').map(
    (r) => parseRecord(r, 'el cobro', ['receivableId', 'accountId', 'date']) as unknown as Collection,
  );
  checkUniqueIds(incomes, 'ingresos');
  checkUniqueIds(cardPayments, 'pagos de tarjeta');
  checkUniqueIds(receivables, 'por cobrar');
  checkUniqueIds(collections, 'cobros');

  for (const i of incomes) checkErrors(`ingreso "${i.description || i.id}"`, validateIncome(i, accounts, i));
  for (const p of cardPayments) checkErrors(`pago de tarjeta ${p.id}`, validateCardPayment(p, accounts, null, p));
  for (const r of receivables) checkErrors(`por cobrar "${r.person || r.id}"`, validateReceivable(r, accounts, 0, r));
  const byId = new Map(receivables.map((r) => [r.id, r]));
  collections.forEach((c, i) => {
    const receivable = byId.get(c.receivableId);
    if (!receivable) fail(`el cobro ${c.id} no corresponde a ningún dinero por cobrar`);
    const { pending } = receivableStatus(receivable, collections.slice(0, i));
    checkErrors(`cobro ${c.id}`, validateCollection(c, accounts, pending, c));
  });
  return { incomes, cardPayments, receivables, collections };
}

/** Transferencias entre cuentas propias (v5). */
function parseTransfers(data: Json, accounts: readonly Account[]): Transfer[] {
  const transfers = requireArray(data, 'transfers').map(
    (r) => parseRecord(r, 'la transferencia', ['fromAccountId', 'toAccountId', 'date', 'note']) as unknown as Transfer,
  );
  checkUniqueIds(transfers, 'transferencias');
  for (const t of transfers) checkErrors(`transferencia ${t.id}`, validateTransfer(t, accounts, t));
  return transfers;
}

/** Valida completamente un respaldo (estructura y referencias) antes de importarlo. */
export function parseBackup(input: unknown): BackupFile {
  if (!isObject(input) || input.app !== BACKUP_APP) fail('no es un archivo de SmartGastos');
  if (typeof input.schemaVersion !== 'number' || input.schemaVersion > BACKUP_SCHEMA_VERSION) {
    fail('versión no soportada; actualiza la aplicación');
  }
  if (!isObject(input.data)) fail('sin datos');
  const data = input.data;

  const paymentMethods = requireArray(data, 'paymentMethods').map((m) => parseCatalogEntry(m, 'métodos de pago'));
  const methodIds = new Set(paymentMethods.map((m) => m.id));
  const catalogs: Catalogs = {
    categories: requireArray(data, 'categories').map(parseCategory),
    accounts: requireArray(data, 'accounts').map((a) => parseAccount(a, methodIds)),
    paymentMethods,
  };
  checkUniqueIds(catalogs.categories, 'categorías');
  checkUniqueIds(catalogs.categories.flatMap((c) => c.subcategories), 'subcategorías');
  checkUniqueIds(catalogs.accounts, 'cuentas');
  checkUniqueIds(catalogs.paymentMethods, 'métodos de pago');

  const expenses = requireArray(data, 'expenses').map(parseExpense);
  checkUniqueIds(expenses, 'gastos');
  for (const e of expenses) {
    // Se pasa el propio gasto como original para aceptar elementos archivados.
    const errors = validateExpense(e, catalogs, e);
    const first = Object.values(errors)[0];
    if (first) fail(`gasto "${e.description || e.id}": ${first}`);
  }

  // Los respaldos v1 no tienen presupuestos.
  const budgets = input.schemaVersion >= 2 ? requireArray(data, 'budgets').map(parseBudget) : [];
  checkUniqueIds(budgets, 'presupuestos');
  budgets.forEach((b, i) => {
    const errors = validateBudget(b, catalogs.categories, budgets.slice(0, i));
    const first = Object.values(errors)[0];
    if (first) fail(`presupuesto ${b.id}: ${first}`);
  });

  // Los respaldos v1 y v2 no tienen vocabulario ni recurrentes.
  const vocabulary = input.schemaVersion >= 3 ? requireArray(data, 'vocabulary').map(parseVocabularyTerm) : [];
  checkUniqueIds(vocabulary, 'vocabulario');
  vocabulary.forEach((t, i) => {
    // El propio término se pasa como original para aceptar categorías archivadas.
    const errors = validateVocabulary(t, catalogs, [...vocabulary.slice(0, i), t], t.id);
    const first = Object.values(errors)[0];
    if (first) fail(`término "${t.term}": ${first}`);
  });

  const recurring = input.schemaVersion >= 3 ? requireArray(data, 'recurring').map(parseRecurring) : [];
  checkUniqueIds(recurring, 'recurrentes');
  for (const r of recurring) {
    const first = Object.values(validateRecurring(r, catalogs, r))[0];
    if (first) fail(`recurrente "${r.description || r.id}": ${first}`);
  }

  // Los respaldos anteriores a v4 no tienen ingresos, pagos ni dinero por cobrar.
  const money =
    input.schemaVersion >= 4
      ? parseMoneyRecords(data, catalogs.accounts)
      : { incomes: [], cardPayments: [], receivables: [], collections: [] };

  const transfers = input.schemaVersion >= 5 ? parseTransfers(data, catalogs.accounts) : [];

  // Los respaldos anteriores a v5 traen la tarjeta genérica: se quita si sobra, igual que en la base.
  if (input.schemaVersion < 5) {
    const used = new Set([...expenses.map((e) => e.accountId), ...recurring.map((r) => r.accountId), ...money.cardPayments.map((p) => p.cardId)]);
    const redundant = redundantGenericCards(catalogs.accounts, used);
    catalogs.accounts = catalogs.accounts.filter((a) => !redundant.includes(a));
  }

  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: isString(input.exportedAt) ? input.exportedAt : '',
    data: { ...catalogs, expenses, budgets, vocabulary, recurring, ...money, transfers },
  };
}
