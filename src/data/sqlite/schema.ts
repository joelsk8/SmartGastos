import type { IndexName, StoreName, StoreValue } from '../storage';
import type { SqlRow, SqlValue } from './driver';

/**
 * Correspondencia entre los modelos de domain/types y las tablas (una por almacén, una columna por
 * campo). TypeScript obliga a que estén todos los campos: agregar uno al modelo sin agregarlo aquí
 * no compila. El esquema se crea y cambia en `migrations.ts`.
 * - `optional`: el campo no existe en el objeto cuando la columna es NULL.
 */
type ColumnType = 'text' | 'integer' | 'boolean' | 'json' | 'optional';
export type RecordStore = Exclude<StoreName, 'meta'>;

interface Table<S extends RecordStore> {
  columns: { [K in keyof StoreValue<S>]-?: ColumnType };
  indexes: Record<IndexName<S>, keyof StoreValue<S>>;
}

const audit = { createdAt: 'text', updatedAt: 'text' } as const;
const entry = { id: 'text', name: 'text', icon: 'text', archived: 'boolean', order: 'integer', ...audit } as const;

export const TABLES: { [S in RecordStore]: Table<S> } = {
  expenses: {
    columns: {
      id: 'text', amount: 'integer', description: 'text', date: 'text', time: 'text', categoryId: 'text', subcategoryId: 'text',
      accountId: 'text', paymentMethodId: 'text', note: 'text', recurringId: 'optional', ...audit,
    },
    indexes: {
      'by-date': 'date', 'by-category': 'categoryId', 'by-subcategory': 'subcategoryId', 'by-account': 'accountId',
      'by-payment-method': 'paymentMethodId', 'by-recurring': 'recurringId',
    },
  },
  // Las subcategorías pertenecen a su categoría y siempre se leen y guardan con ella.
  categories: { columns: { ...entry, color: 'text', subcategories: 'json' }, indexes: {} },
  accounts: { columns: { ...entry, defaultPaymentMethodId: 'text', kind: 'text', initialBalance: 'integer', dueDay: 'integer' }, indexes: {} },
  paymentMethods: { columns: entry, indexes: {} },
  budgets: {
    columns: { id: 'text', categoryId: 'text', amount: 'integer', period: 'text', active: 'boolean', ...audit },
    indexes: { 'by-category': 'categoryId' },
  },
  vocabulary: {
    columns: { id: 'text', term: 'text', normalized: 'text', categoryId: 'text', subcategoryId: 'text', ...audit },
    indexes: { 'by-term': 'normalized', 'by-category': 'categoryId' },
  },
  recurring: {
    columns: {
      id: 'text', description: 'text', amount: 'integer', categoryId: 'text', subcategoryId: 'text', accountId: 'text', paymentMethodId: 'text',
      frequency: 'text', nextDate: 'text', anchorDay: 'integer', active: 'boolean', ...audit,
    },
    indexes: {},
  },
  incomes: { columns: { id: 'text', amount: 'integer', description: 'text', date: 'text', accountId: 'text', type: 'text', ...audit }, indexes: {} },
  cardPayments: { columns: { id: 'text', cardId: 'text', accountId: 'text', amount: 'integer', date: 'text', ...audit }, indexes: {} },
  receivables: {
    columns: { id: 'text', person: 'text', amount: 'integer', concept: 'text', date: 'text', accountId: 'text', sourceAccountId: 'text', ...audit },
    indexes: {},
  },
  collections: {
    columns: { id: 'text', receivableId: 'text', accountId: 'text', amount: 'integer', date: 'text', ...audit },
    indexes: { 'by-receivable': 'receivableId' },
  },
  transfers: {
    columns: { id: 'text', fromAccountId: 'text', toAccountId: 'text', amount: 'integer', date: 'text', note: 'text', ...audit },
    indexes: {},
  },
};

/** Columnas de una tabla; `id` siempre va primero. */
export function columnsOf(store: RecordStore): Array<[name: string, type: ColumnType]> {
  return Object.entries(TABLES[store].columns) as Array<[string, ColumnType]>;
}

export function indexColumn(store: RecordStore, index: string): string {
  const column = (TABLES[store].indexes as Record<string, string>)[index];
  if (!column) throw new Error(`Índice desconocido: ${store}.${index}`);
  return column;
}

export function toRow(store: RecordStore, value: object): SqlValue[] {
  return columnsOf(store).map(([name, type]) => {
    const field = (value as Record<string, unknown>)[name];
    if (field === undefined || field === null) return null;
    if (type === 'boolean') return field ? 1 : 0;
    return type === 'json' ? JSON.stringify(field) : (field as SqlValue);
  });
}

export function fromRow<S extends RecordStore>(store: S, row: SqlRow): StoreValue<S> {
  const value: Record<string, unknown> = {};
  for (const [name, type] of columnsOf(store)) {
    const field = row[name] ?? null;
    if (field === null && type === 'optional') continue;
    value[name] = field === null ? null : type === 'boolean' ? field === 1 : type === 'json' ? JSON.parse(String(field)) : field;
  }
  return value as unknown as StoreValue<S>;
}
