import { DomainError } from './errors';
import { isValidColor, validateExpense } from './validation';
import type { Account, Catalogs, Category, Expense, PaymentMethod } from './types';

export const BACKUP_APP = 'SmartGastos';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupData {
  categories: Category[];
  accounts: Account[];
  paymentMethods: PaymentMethod[];
  expenses: Expense[];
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

function parseCatalogEntry(raw: unknown, label: string): Account {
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
    ...parseAudit(raw, `el gasto ${raw.id}`),
  };
}

/** Valida completamente un respaldo (estructura y referencias) antes de importarlo. */
export function parseBackup(input: unknown): BackupFile {
  if (!isObject(input) || input.app !== BACKUP_APP) fail('no es un archivo de SmartGastos');
  if (typeof input.schemaVersion !== 'number' || input.schemaVersion > BACKUP_SCHEMA_VERSION) {
    fail('versión no soportada; actualiza la aplicación');
  }
  if (!isObject(input.data)) fail('sin datos');
  const data = input.data;

  const catalogs: Catalogs = {
    categories: requireArray(data, 'categories').map(parseCategory),
    accounts: requireArray(data, 'accounts').map((a) => parseCatalogEntry(a, 'cuentas')),
    paymentMethods: requireArray(data, 'paymentMethods').map((m) => parseCatalogEntry(m, 'métodos de pago')),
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

  return {
    app: BACKUP_APP,
    schemaVersion: input.schemaVersion,
    exportedAt: isString(input.exportedAt) ? input.exportedAt : '',
    data: { ...catalogs, expenses },
  };
}
