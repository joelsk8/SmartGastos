import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { createRepositories } from '../data';
import { openCapacitorDriver } from '../data/sqlite/capacitorDriver';
import { migrate } from '../data/sqlite/migrations';
import { SqliteDB } from '../data/sqlite/sqliteDB';
import type { Platform } from './types';

const DB_NAME = 'smartgastos';
const FOLDER = 'SmartGastos';
/** Copia temporal que se entrega al menú de compartir; se borra en la siguiente exportación o al abrir la app. */
const SHARED = 'exports';

const clearShared = () => Filesystem.rmdir({ path: SHARED, directory: Directory.Cache, recursive: true }).catch(() => undefined);

/** Con la hora en el nombre, un respaldo nunca reemplaza a otro del mismo día. */
function withTime(name: string): string {
  const time = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  return name.replace(/(\.\w+)$/, `-${time}$1`);
}

/** Botón Atrás de Android: cierra la hoja abierta, vuelve a la pantalla anterior o deja la app en segundo plano. */
function handleBackButton() {
  void App.addListener('backButton', ({ canGoBack }) => {
    if (document.querySelector('.sheet')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    else if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
}

/** Android e iOS (Capacitor). */
export const platform: Platform = {
  async openRepositories() {
    if (Capacitor.getPlatform() === 'android') handleBackButton();
    void clearShared();
    const driver = await openCapacitorDriver(DB_NAME);
    await migrate(driver);
    return createRepositories(new SqliteDB(driver));
  },
  storageHelp: 'Cierra la aplicación y vuelve a abrirla. Verifica también que el teléfono tenga espacio libre y no desinstales la app: se borrarían tus datos.',
  async saveFile({ name, content }) {
    const fileName = withTime(name);
    const file = { data: content, encoding: Encoding.UTF8, recursive: true };
    let location: string | null = null;
    if (Capacitor.getPlatform() === 'android') {
      // El menú de compartir de Android no siempre ofrece guardar en el teléfono: se deja una copia en Documentos.
      location = await Filesystem.writeFile({ ...file, path: `${FOLDER}/${fileName}`, directory: Directory.Documents }).then(
        () => `Documentos/${FOLDER}`,
        () => null,
      );
    }
    await clearShared();
    const { uri } = await Filesystem.writeFile({ ...file, path: `${SHARED}/${fileName}`, directory: Directory.Cache });
    try {
      await Share.share({ title: fileName, files: [uri], dialogTitle: 'Guardar o compartir' });
      return location ?? '';
    } catch (error) {
      if (location || /cancel/i.test(String((error as Error).message))) return location;
      throw error;
    }
  },
};
