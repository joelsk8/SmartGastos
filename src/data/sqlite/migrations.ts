import { DomainError } from '../../domain/errors';
import { seedAccounts, seedCategories, seedPaymentMethods } from '../../domain/seed';
import type { SqlDriver } from './driver';
import { insertStatement } from './sqliteDB';

/**
 * Migraciones de SQLite. Equivale a las `migrateVn` de `../db.ts`, con numeración propia: la v1 de
 * SQLite nace con el esquema de la v6 de IndexedDB.
 *
 * Para cambiar el esquema:
 *  1. Agrega al final otra entrada con la versión siguiente. No edites las ya publicadas.
 *  2. Usa `ALTER TABLE … ADD COLUMN`, `CREATE TABLE` o `UPDATE`; no borres datos del usuario.
 *  3. Actualiza `TABLES` en `schema.ts` (una prueba comprueba que coincida con la base).
 *  4. Haz el cambio equivalente en `../db.ts` y, si cambia el respaldo, en `domain/backup.ts`.
 *
 * Al abrir la app se aplican las pendientes en una sola transacción: si una falla, la base queda como estaba.
 */
export interface SqlMigration {
  version: number;
  up(driver: SqlDriver): Promise<void>;
}

const ddl = (...statements: string[]) => (driver: SqlDriver) => driver.run(statements.map((sql) => ({ sql, params: [] })));

const ENTRY = '"id" TEXT PRIMARY KEY NOT NULL, "name" TEXT NOT NULL, "icon" TEXT NOT NULL, "archived" INTEGER NOT NULL, "order" INTEGER NOT NULL';
const AUDIT = '"createdAt" TEXT NOT NULL, "updatedAt" TEXT NOT NULL';
const ID = '"id" TEXT PRIMARY KEY NOT NULL';

export const MIGRATIONS: SqlMigration[] = [
  {
    version: 1,
    up: ddl(
      `CREATE TABLE "categories" (${ENTRY}, "color" TEXT NOT NULL, "subcategories" TEXT NOT NULL, ${AUDIT})`,
      `CREATE TABLE "accounts" (${ENTRY}, "defaultPaymentMethodId" TEXT, "kind" TEXT NOT NULL, "initialBalance" INTEGER, "dueDay" INTEGER, ${AUDIT})`,
      `CREATE TABLE "paymentMethods" (${ENTRY}, ${AUDIT})`,
      `CREATE TABLE "expenses" (${ID}, "amount" INTEGER NOT NULL, "description" TEXT NOT NULL, "date" TEXT NOT NULL, "time" TEXT NOT NULL, "categoryId" TEXT NOT NULL, "subcategoryId" TEXT, "accountId" TEXT NOT NULL, "paymentMethodId" TEXT NOT NULL, "note" TEXT NOT NULL, "recurringId" TEXT, ${AUDIT})`,
      'CREATE INDEX "expenses_date" ON "expenses" ("date")',
      'CREATE INDEX "expenses_category" ON "expenses" ("categoryId")',
      'CREATE INDEX "expenses_subcategory" ON "expenses" ("subcategoryId")',
      'CREATE INDEX "expenses_account" ON "expenses" ("accountId")',
      'CREATE INDEX "expenses_payment_method" ON "expenses" ("paymentMethodId")',
      'CREATE INDEX "expenses_recurring" ON "expenses" ("recurringId")',
      `CREATE TABLE "budgets" (${ID}, "categoryId" TEXT, "amount" INTEGER NOT NULL, "period" TEXT NOT NULL, "active" INTEGER NOT NULL, ${AUDIT})`,
      'CREATE INDEX "budgets_category" ON "budgets" ("categoryId")',
      `CREATE TABLE "vocabulary" (${ID}, "term" TEXT NOT NULL, "normalized" TEXT NOT NULL, "categoryId" TEXT NOT NULL, "subcategoryId" TEXT, ${AUDIT})`,
      'CREATE UNIQUE INDEX "vocabulary_term" ON "vocabulary" ("normalized")',
      'CREATE INDEX "vocabulary_category" ON "vocabulary" ("categoryId")',
      `CREATE TABLE "recurring" (${ID}, "description" TEXT NOT NULL, "amount" INTEGER NOT NULL, "categoryId" TEXT NOT NULL, "subcategoryId" TEXT, "accountId" TEXT NOT NULL, "paymentMethodId" TEXT NOT NULL, "frequency" TEXT NOT NULL, "nextDate" TEXT NOT NULL, "anchorDay" INTEGER NOT NULL, "active" INTEGER NOT NULL, ${AUDIT})`,
      `CREATE TABLE "incomes" (${ID}, "amount" INTEGER NOT NULL, "description" TEXT NOT NULL, "date" TEXT NOT NULL, "accountId" TEXT NOT NULL, "type" TEXT, ${AUDIT})`,
      `CREATE TABLE "cardPayments" (${ID}, "cardId" TEXT NOT NULL, "accountId" TEXT NOT NULL, "amount" INTEGER NOT NULL, "date" TEXT NOT NULL, ${AUDIT})`,
      `CREATE TABLE "receivables" (${ID}, "person" TEXT NOT NULL, "amount" INTEGER NOT NULL, "concept" TEXT NOT NULL, "date" TEXT NOT NULL, "accountId" TEXT, "sourceAccountId" TEXT, ${AUDIT})`,
      `CREATE TABLE "collections" (${ID}, "receivableId" TEXT NOT NULL, "accountId" TEXT NOT NULL, "amount" INTEGER NOT NULL, "date" TEXT NOT NULL, ${AUDIT})`,
      'CREATE INDEX "collections_receivable" ON "collections" ("receivableId")',
      `CREATE TABLE "transfers" (${ID}, "fromAccountId" TEXT NOT NULL, "toAccountId" TEXT NOT NULL, "amount" INTEGER NOT NULL, "date" TEXT NOT NULL, "note" TEXT NOT NULL, ${AUDIT})`,
      'CREATE TABLE "meta" ("key" TEXT PRIMARY KEY NOT NULL, "value" TEXT NOT NULL)',
    ),
  },
];

/** Datos iniciales de una base nueva: los mismos que en la web. */
function seed(driver: SqlDriver): Promise<void> {
  const now = new Date().toISOString();
  return driver.run([
    ...seedCategories(now).map((c) => insertStatement('categories', c)),
    ...seedAccounts(now).map((a) => insertStatement('accounts', a)),
    ...seedPaymentMethods(now).map((m) => insertStatement('paymentMethods', m)),
  ]);
}

/**
 * Lleva la base a la última versión. La versión se guarda en una tabla propia y no en
 * `PRAGMA user_version`, que el plugin de Capacitor usa para su propio sistema.
 */
export async function migrate(driver: SqlDriver, migrations: readonly SqlMigration[] = MIGRATIONS): Promise<void> {
  await driver.begin();
  try {
    await driver.run([{ sql: 'CREATE TABLE IF NOT EXISTS "schema_migrations" ("version" INTEGER PRIMARY KEY NOT NULL, "appliedAt" TEXT NOT NULL)', params: [] }]);
    const [row] = await driver.query('SELECT MAX("version") AS "version" FROM "schema_migrations"');
    const current = Number(row?.version ?? 0);
    const latest = Math.max(...migrations.map((m) => m.version));
    if (current > latest) throw new DomainError('Tus datos son de una versión más reciente de SmartGastos. Actualiza la aplicación.');
    for (const migration of migrations) {
      if (migration.version <= current) continue;
      await migration.up(driver);
      await driver.run([{ sql: 'INSERT INTO "schema_migrations" ("version", "appliedAt") VALUES (?, ?)', params: [migration.version, new Date().toISOString()] }]);
    }
    if (current === 0) await seed(driver);
    await driver.commit();
  } catch (error) {
    await driver.rollback().catch(() => undefined);
    throw error;
  }
}
