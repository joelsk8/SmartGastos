import type { DBSchema, StoreNames as IdbStoreNames } from 'idb';
import type { Account, Budget, CardPayment, Category, Collection, Expense, Income, PaymentMethod, Receivable, RecurringExpense, Transfer, VocabularyTerm } from '../domain/types';

/**
 * Contrato de almacenamiento que usan los repositorios. Tiene dos motores:
 * - IndexedDB (web/PWA): `db.ts`.
 * - SQLite (Android e iOS): `sqlite/`.
 * Los repositorios y las reglas de negocio son los mismos en ambos; ninguna pantalla sabe cuál se usa.
 */
export interface SmartGastosSchema extends DBSchema {
  expenses: {
    key: string;
    value: Expense;
    indexes: {
      'by-date': string;
      'by-category': string;
      'by-subcategory': string;
      'by-account': string;
      'by-payment-method': string;
      /** v3: gastos generados por un recurrente (los manuales no tienen el campo y no se indexan). */
      'by-recurring': string;
    };
  };
  categories: { key: string; value: Category };
  accounts: { key: string; value: Account };
  paymentMethods: { key: string; value: PaymentMethod };
  /** v2: presupuestos por categoría (o general) y período. */
  budgets: { key: string; value: Budget; indexes: { 'by-category': string } };
  /** v3: vocabulario personal del registro rápido; la clave normalizada es única. */
  vocabulary: { key: string; value: VocabularyTerm; indexes: { 'by-term': string; 'by-category': string } };
  /** v3: gastos recurrentes. */
  recurring: { key: string; value: RecurringExpense };
  /** v5: dinero recibido. */
  incomes: { key: string; value: Income };
  /** v5: pagos de tarjetas de crédito. */
  cardPayments: { key: string; value: CardPayment };
  /** v5: dinero por cobrar y sus cobros. */
  receivables: { key: string; value: Receivable };
  collections: { key: string; value: Collection; indexes: { 'by-receivable': string } };
  /** v6: transferencias entre cuentas propias. */
  transfers: { key: string; value: Transfer };
  /** Preferencias y metadatos clave/valor. */
  meta: { key: string; value: unknown };
}

export type StoreName = IdbStoreNames<SmartGastosSchema>;
export type StoreValue<S extends StoreName> = SmartGastosSchema[S]['value'];
export type IndexName<S extends StoreName> = SmartGastosSchema[S] extends { indexes: infer I } ? keyof I & string : never;

export interface StoreIndex<S extends StoreName> {
  getAll(key: string): Promise<StoreValue<S>[]>;
  getAllKeys(key: string): Promise<string[]>;
  count(key: string): Promise<number>;
}

export interface Store<S extends StoreName> {
  get(id: string): Promise<StoreValue<S> | undefined>;
  getAll(): Promise<StoreValue<S>[]>;
  index(name: IndexName<S>): StoreIndex<S>;
  /** Falla si el id ya existe. */
  add(value: StoreValue<S>): Promise<unknown>;
  /** Crea o reemplaza. */
  put(value: StoreValue<S>, key?: string): Promise<unknown>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Transacción: se confirma sola cuando no quedan operaciones pendientes (como en IndexedDB), así que
 * dentro de ella solo se esperan sus propias operaciones. Si una falla o se llama a `abort`, no cambia nada.
 */
export interface Transaction<S extends StoreName> {
  objectStore<N extends S>(name: N): Store<N>;
  /** Se resuelve al confirmar y se rechaza si se canceló. */
  readonly done: Promise<void>;
  abort(): void;
}

export interface AppDB {
  get<S extends StoreName>(store: S, key: string): Promise<StoreValue<S> | undefined>;
  getAll<S extends StoreName>(store: S): Promise<StoreValue<S>[]>;
  count(store: StoreName): Promise<number>;
  countFromIndex<S extends StoreName>(store: S, index: IndexName<S>, key: string): Promise<number>;
  add<S extends StoreName>(store: S, value: StoreValue<S>): Promise<unknown>;
  /** `key` solo se usa en `meta`; los demás registros llevan su id. */
  put<S extends StoreName>(store: S, value: StoreValue<S>, key?: string): Promise<unknown>;
  delete(store: StoreName, key: string): Promise<void>;
  transaction<S extends StoreName>(stores: readonly S[], mode?: 'readonly' | 'readwrite'): Transaction<S>;
  close(): void;
}
