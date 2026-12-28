export type SqlValue = string | number | null;
export type SqlRow = Record<string, SqlValue>;

export interface SqlStatement {
  sql: string;
  params: SqlValue[];
}

/**
 * Lo mínimo que se necesita de SQLite. En el celular lo implementa el plugin de Capacitor
 * (`capacitorDriver.ts`) y en las pruebas, el SQLite de Node (`test/nodeSqlite.ts`).
 */
export interface SqlDriver {
  query(sql: string, params?: SqlValue[]): Promise<SqlRow[]>;
  /** Ejecuta en orden, dentro de la transacción abierta. */
  run(statements: SqlStatement[]): Promise<void>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  close(): Promise<void>;
}
