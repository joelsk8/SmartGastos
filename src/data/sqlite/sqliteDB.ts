import type { AppDB, Store, StoreIndex, StoreName, StoreValue, Transaction } from '../storage';
import type { SqlDriver, SqlRow, SqlStatement, SqlValue } from './driver';
import { columnsOf, fromRow, indexColumn, toRow, type RecordStore } from './schema';

const quote = (name: string) => `"${name}"`;

export function insertStatement(store: RecordStore, value: object): SqlStatement {
  const columns = columnsOf(store).map(([name]) => quote(name));
  return { sql: `INSERT INTO ${quote(store)} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, params: toRow(store, value) };
}

/** Crea o reemplaza por id. No usa REPLACE: borraría otra fila si chocara un índice único. */
function upsertStatement(store: StoreName, value: unknown, key?: string): SqlStatement {
  if (store === 'meta') {
    return {
      sql: 'INSERT INTO "meta" ("key", "value") VALUES (?, ?) ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value"',
      params: [key ?? '', JSON.stringify(value)],
    };
  }
  const insert = insertStatement(store, value as object);
  const updates = columnsOf(store).filter(([name]) => name !== 'id').map(([name]) => `${quote(name)} = excluded.${quote(name)}`);
  return { sql: `${insert.sql} ON CONFLICT ("id") DO UPDATE SET ${updates.join(', ')}`, params: insert.params };
}

const keyColumn = (store: StoreName) => (store === 'meta' ? 'key' : 'id');

function parse<S extends StoreName>(store: S, row: SqlRow): StoreValue<S> {
  return (store === 'meta' ? JSON.parse(String(row.value)) : fromRow(store as RecordStore, row)) as StoreValue<S>;
}

/** Turnos: la conexión es una sola, así que cada transacción espera a que termine la anterior. */
class Lock {
  private last: Promise<void> = Promise.resolve();

  /** Espera su turno y devuelve la función que lo libera. */
  acquire(): Promise<() => void> {
    const previous = this.last;
    let release!: () => void;
    this.last = new Promise((resolve) => (release = resolve));
    return previous.then(() => release);
  }
}

class SqliteTransaction implements Transaction<StoreName> {
  readonly done: Promise<void>;
  private readonly ready: Promise<void>;
  private resolveDone!: () => void;
  private rejectDone!: (error: unknown) => void;
  private release: () => void = () => undefined;
  private pending = 0;
  private finished = false;
  private error: unknown = null;
  /** Escrituras pedidas a la vez (p. ej. al importar): van juntas en una sola llamada nativa. */
  private batch: { statements: SqlStatement[]; result: Promise<void> } | null = null;

  constructor(
    private readonly driver: SqlDriver,
    lock: Lock,
    private readonly write: boolean,
  ) {
    this.done = new Promise((resolve, reject) => {
      this.resolveDone = resolve;
      this.rejectDone = reject;
    });
    this.done.catch(() => undefined);
    this.ready = lock.acquire().then((release) => {
      this.release = release;
      return this.write ? this.driver.begin() : undefined;
    });
    this.enqueue(async () => undefined).catch(() => undefined);
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    if (this.finished) return Promise.reject(new Error('La transacción ya terminó'));
    this.pending += 1;
    const result = this.ready.then(() => {
      if (this.error) throw this.error;
      return operation();
    });
    result.then(
      () => {
        this.pending -= 1;
        // Tras la última operación, el código que la esperaba sigue en microtareas: si al
        // terminar no pidió nada más, la transacción está completa.
        if (this.pending === 0) setTimeout(() => this.pending === 0 && this.finish(null));
      },
      (error: unknown) => {
        this.pending -= 1;
        this.finish(error);
      },
    );
    return result;
  }

  private finish(error: unknown) {
    if (this.finished) return;
    this.finished = true;
    this.error = error;
    void this.close();
  }

  private async close() {
    try {
      await this.ready;
      if (this.error) throw this.error;
      if (this.write) await this.driver.commit();
      this.resolveDone();
    } catch (error) {
      if (this.write) await this.driver.rollback().catch(() => undefined);
      this.rejectDone(error);
    } finally {
      this.release();
    }
  }

  abort() {
    this.finish(new Error('Transacción cancelada'));
  }

  query(sql: string, params: SqlValue[] = []): Promise<SqlRow[]> {
    this.batch = null;
    return this.enqueue(() => this.driver.query(sql, params));
  }

  run(statement: SqlStatement): Promise<void> {
    if (!this.write) return Promise.reject(new Error('La transacción es de solo lectura'));
    if (!this.batch) {
      const statements: SqlStatement[] = [];
      const batch = {
        statements,
        result: this.enqueue(() => {
          if (this.batch === batch) this.batch = null;
          return this.driver.run(statements);
        }),
      };
      this.batch = batch;
    }
    this.batch.statements.push(statement);
    return this.batch.result;
  }

  objectStore<N extends StoreName>(name: N): Store<N> {
    const table = quote(name);
    const key = quote(keyColumn(name));
    return {
      get: async (id) => {
        const [row] = await this.query(`SELECT * FROM ${table} WHERE ${key} = ?`, [id]);
        return row && parse(name, row);
      },
      getAll: async () => (await this.query(`SELECT * FROM ${table} ORDER BY ${key}`)).map((row) => parse(name, row)),
      index: (index) => this.index(name, quote(indexColumn(name as RecordStore, index))),
      add: (value) => this.run(insertStatement(name as RecordStore, value as object)),
      put: (value, metaKey) => this.run(upsertStatement(name, value, metaKey)),
      delete: (id) => this.run({ sql: `DELETE FROM ${table} WHERE ${key} = ?`, params: [id] }),
      clear: () => this.run({ sql: `DELETE FROM ${table}`, params: [] }),
    };
  }

  private index<N extends StoreName>(name: N, column: string): StoreIndex<N> {
    const from = `FROM ${quote(name)} WHERE ${column} = ?`;
    return {
      getAll: async (value) => (await this.query(`SELECT * ${from} ORDER BY "id"`, [value])).map((row) => parse(name, row)),
      getAllKeys: async (value) => (await this.query(`SELECT "id" ${from} ORDER BY "id"`, [value])).map((row) => String(row.id)),
      count: async (value) => Number((await this.query(`SELECT COUNT(*) AS "n" ${from}`, [value]))[0]?.n ?? 0),
    };
  }
}

/** Motor SQLite del contrato de almacenamiento. Recibe la base ya migrada (ver `migrations.ts`). */
export class SqliteDB implements AppDB {
  private readonly lock = new Lock();

  constructor(private readonly driver: SqlDriver) {}

  transaction<S extends StoreName>(_stores: readonly S[], mode: 'readonly' | 'readwrite' = 'readonly'): Transaction<S> {
    return new SqliteTransaction(this.driver, this.lock, mode === 'readwrite');
  }

  private read<S extends StoreName>(store: S): Store<S> {
    return this.transaction([store]).objectStore(store);
  }

  private async write<S extends StoreName>(store: S, action: (target: Store<S>) => Promise<unknown>): Promise<void> {
    const tx = this.transaction([store], 'readwrite');
    await Promise.all([action(tx.objectStore(store)), tx.done]);
  }

  get<S extends StoreName>(store: S, key: string) {
    return this.read(store).get(key);
  }

  getAll<S extends StoreName>(store: S) {
    return this.read(store).getAll();
  }

  async count(store: StoreName): Promise<number> {
    const tx = new SqliteTransaction(this.driver, this.lock, false);
    return Number((await tx.query(`SELECT COUNT(*) AS "n" FROM ${quote(store)}`))[0]?.n ?? 0);
  }

  countFromIndex: AppDB['countFromIndex'] = (store, index, key) => this.read(store).index(index).count(key);

  add<S extends StoreName>(store: S, value: StoreValue<S>) {
    return this.write(store, (s) => s.add(value));
  }

  put<S extends StoreName>(store: S, value: StoreValue<S>, key?: string) {
    return this.write(store, (s) => s.put(value, key));
  }

  delete(store: StoreName, key: string) {
    return this.write(store, (s) => s.delete(key));
  }

  close() {
    void this.lock.acquire().then((release) => this.driver.close().finally(release));
  }
}
