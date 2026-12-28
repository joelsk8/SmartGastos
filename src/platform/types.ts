import type { Repositories } from '../data';

export interface SaveFile {
  name: string;
  content: string;
  mimeType: string;
}

/**
 * Lo único que cambia entre la web y las apps de Android e iOS. `@platform` apunta a `web.ts` o a
 * `native.ts` según el build (ver vite.config.ts); pantallas y reglas de negocio son las mismas.
 */
export interface Platform {
  /** Abre el almacenamiento local: IndexedDB en la web, SQLite en el celular. */
  openRepositories(): Promise<Repositories>;
  /** Qué revisar si el almacenamiento no abre. */
  storageHelp: string;
  /**
   * Entrega un archivo al usuario: descarga en la web, guardar o compartir en el celular.
   * Devuelve dónde quedó (para el aviso) o `null` si el usuario lo canceló.
   */
  saveFile(file: SaveFile): Promise<string | null>;
  /** Tipos que muestra el selector al importar un respaldo (`undefined`: todos). */
  backupFileTypes?: string;
}
