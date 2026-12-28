import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openAppDB } from '../data/db';
import type { SqlDriver, SqlRow } from '../data/sqlite/driver';
import { migrate } from '../data/sqlite/migrations';
import { SqliteDB } from '../data/sqlite/sqliteDB';
import type { AppDB } from '../data/storage';

/** El SQLite real incluido en Node, con la misma interfaz que el plugin del celular. */
export function nodeDriver(path = ':memory:'): SqlDriver {
  const db = new DatabaseSync(path);
  return {
    query: async (sql, params = []) => db.prepare(sql).all(...params).map((row) => ({ ...row }) as SqlRow),
    run: async (statements) => {
      for (const { sql, params } of statements) db.prepare(sql).run(...params);
    },
    begin: async () => db.exec('BEGIN'),
    commit: async () => db.exec('COMMIT'),
    rollback: async () => db.exec('ROLLBACK'),
    close: async () => db.close(),
  };
}

const dir = mkdtempSync(join(tmpdir(), 'smartgastos-'));

export async function openSqlite(name: string): Promise<AppDB> {
  const driver = nodeDriver(join(dir, `${name}.db`));
  await migrate(driver);
  return new SqliteDB(driver);
}

/** Motor de las pruebas de repositorios: se ejecutan completas en los dos (ver `projects` en vite.config.ts). */
export const onSqlite = process.env.TEST_ENGINE === 'sqlite';
export const openTestDB: (name: string) => Promise<AppDB> = onSqlite ? openSqlite : openAppDB;
