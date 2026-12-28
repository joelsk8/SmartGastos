import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import type { SqlDriver, SqlRow } from './driver';

/** Abre la base en el almacenamiento privado de la app (Android e iOS). */
export async function openCapacitorDriver(name: string): Promise<SqlDriver> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  // Si la vista web se recargó, la conexión nativa anterior sigue abierta: se cierra (y se descarta lo no confirmado).
  await sqlite.checkConnectionsConsistency();
  // La versión que recibe el plugin es la de su propio sistema de migraciones, que no se usa.
  const connection = await sqlite.createConnection(name, false, 'no-encryption', 1, false);
  await connection.open();
  return {
    query: async (sql, params = []) => ((await connection.query(sql, params)).values ?? []) as SqlRow[],
    run: async (statements) => {
      await connection.executeSet(statements.map(({ sql, params }) => ({ statement: sql, values: params })), false);
    },
    begin: async () => void (await connection.beginTransaction()),
    commit: async () => void (await connection.commitTransaction()),
    rollback: async () => void (await connection.rollbackTransaction()),
    close: () => sqlite.closeConnection(name, false),
  };
}
