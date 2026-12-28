import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { NU_ACCOUNT_ID, NU_NAMES, SEED_ACCOUNT_DEFAULT_METHOD, seedAccounts, seedCategories, seedPaymentMethods, redundantGenericCards, upgradeAccount } from '../domain/seed';
import { normalizeText } from '../domain/text';
import type { Account, Budget, CardPayment, Category, Collection, Expense, Income, PaymentMethod, Receivable, RecurringExpense, Transfer, VocabularyTerm } from '../domain/types';

export const DB_NAME = 'smartgastos';
export const DB_VERSION = 6;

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

export type AppDB = IDBPDatabase<SmartGastosSchema>;
type UpgradeTx = IDBPTransaction<SmartGastosSchema, StoreNames<SmartGastosSchema>[], 'versionchange'>;

/** v1: almacenes base y datos iniciales. */
function migrateV1(db: AppDB, tx: UpgradeTx) {
  const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
  expenses.createIndex('by-date', 'date');
  expenses.createIndex('by-category', 'categoryId');
  expenses.createIndex('by-subcategory', 'subcategoryId');
  expenses.createIndex('by-account', 'accountId');
  expenses.createIndex('by-payment-method', 'paymentMethodId');
  db.createObjectStore('categories', { keyPath: 'id' });
  db.createObjectStore('accounts', { keyPath: 'id' });
  db.createObjectStore('paymentMethods', { keyPath: 'id' });
  db.createObjectStore('meta');

  const now = new Date().toISOString();
  for (const c of seedCategories(now)) void tx.objectStore('categories').put(c);
  for (const a of seedAccounts(now)) void tx.objectStore('accounts').put(a);
  for (const m of seedPaymentMethods(now)) void tx.objectStore('paymentMethods').put(m);
}

/** v2: presupuestos y método de pago por defecto en las cuentas existentes. */
async function migrateV2(db: AppDB, tx: UpgradeTx) {
  const budgets = db.createObjectStore('budgets', { keyPath: 'id' });
  budgets.createIndex('by-category', 'categoryId');

  const methods = new Set(await tx.objectStore('paymentMethods').getAllKeys());
  const accounts = tx.objectStore('accounts');
  for (const account of await accounts.getAll()) {
    if (account.defaultPaymentMethodId !== undefined) continue;
    const seeded = SEED_ACCOUNT_DEFAULT_METHOD[account.id];
    await accounts.put({ ...account, defaultPaymentMethodId: seeded && methods.has(seeded) ? seeded : null });
  }
}

/**
 * v3: vocabulario personal, gastos recurrentes e índice de origen en los gastos.
 * Solo agrega almacenes e índices: no reescribe ni mueve registros existentes,
 * así que no puede perder ni duplicar gastos. (IndexedDB no permite volver a
 * una versión anterior; para regresar a una versión previa de la app se usa
 * el respaldo JSON, que conserva todos los datos.)
 */
function migrateV3(db: AppDB, tx: UpgradeTx) {
  const vocabulary = db.createObjectStore('vocabulary', { keyPath: 'id' });
  vocabulary.createIndex('by-term', 'normalized', { unique: true });
  vocabulary.createIndex('by-category', 'categoryId');
  db.createObjectStore('recurring', { keyPath: 'id' });
  tx.objectStore('expenses').createIndex('by-recurring', 'recurringId');
}

/**
 * v4: agrega la cuenta Nu a las bases existentes (las nuevas ya la traen desde v1).
 * Solo inserta un registro si no existe uno con su id o un nombre equivalente;
 * no modifica gastos, presupuestos ni otras cuentas.
 */
async function migrateV4(tx: UpgradeTx) {
  const accounts = tx.objectStore('accounts');
  const existing = await accounts.getAll();
  if (existing.some((a) => a.id === NU_ACCOUNT_ID || NU_NAMES.has(normalizeText(a.name)))) return;
  const seed = seedAccounts(new Date().toISOString()).find((a) => a.id === NU_ACCOUNT_ID);
  if (!seed) return;
  const methods = new Set(await tx.objectStore('paymentMethods').getAllKeys());
  const method = seed.defaultPaymentMethodId;
  await accounts.add({
    ...seed,
    order: existing.reduce((max, a) => Math.max(max, a.order), -1) + 1,
    defaultPaymentMethodId: method && methods.has(method) ? method : null,
  });
}

/**
 * v5: ingresos, pagos de tarjeta y dinero por cobrar; las cuentas reciben tipo, saldo inicial
 * y día de pago. No toca los gastos: los hechos antes con una tarjeta pasan a formar parte de
 * su deuda porque ya guardan la cuenta. El saldo queda sin indicar hasta que el usuario lo escriba.
 */
async function migrateV5(db: AppDB, tx: UpgradeTx) {
  db.createObjectStore('incomes', { keyPath: 'id' });
  db.createObjectStore('cardPayments', { keyPath: 'id' });
  db.createObjectStore('receivables', { keyPath: 'id' });
  db.createObjectStore('collections', { keyPath: 'id' }).createIndex('by-receivable', 'receivableId');
  const accounts = tx.objectStore('accounts');
  for (const account of await accounts.getAll()) await accounts.put(upgradeAccount(account));
}

/**
 * v6: transferencias y tipo detallado de las cuentas. Además quita la cuenta genérica "Tarjeta crédito"
 * solo si está vacía y ya hay una tarjeta con nombre propio (como Nu): eran el mismo instrumento.
 * Con cualquier registro o deuda se conserva intacta.
 */
async function migrateV6(db: AppDB, tx: UpgradeTx) {
  db.createObjectStore('transfers', { keyPath: 'id' });
  const store = tx.objectStore('accounts');
  const accounts = (await store.getAll()).map(upgradeAccount);
  for (const account of accounts) await store.put(account);
  const [expenses, recurring, payments] = await Promise.all([
    tx.objectStore('expenses').getAll(),
    tx.objectStore('recurring').getAll(),
    tx.objectStore('cardPayments').getAll(),
  ]);
  const used = new Set([...expenses.map((e) => e.accountId), ...recurring.map((r) => r.accountId), ...payments.map((p) => p.cardId)]);
  for (const card of redundantGenericCards(accounts, used)) await store.delete(card.id);
}

/**
 * Abre la base de datos local. Cada versión nueva agrega su función de
 * migración y se encadena aquí sin modificar las anteriores.
 */
export function openAppDB(name: string = DB_NAME): Promise<AppDB> {
  const opened = openDB<SmartGastosSchema>(name, DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) migrateV1(db, tx);
      if (oldVersion < 2) await migrateV2(db, tx);
      if (oldVersion < 3) migrateV3(db, tx);
      if (oldVersion < 4) await migrateV4(tx);
      if (oldVersion < 5) await migrateV5(db, tx);
      if (oldVersion < 6) await migrateV6(db, tx);
    },
    // Otra pestaña (o una versión nueva tras actualizar la PWA) necesita migrar:
    // se cierra esta conexión para no bloquearla y se recarga con el código nuevo.
    blocking() {
      void opened.then((db) => {
        db.close();
        if (typeof window !== 'undefined' && name === DB_NAME) window.location.reload();
      });
    },
  });
  return opened;
}
