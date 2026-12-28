import { createRepositories } from '../data';
import { openAppDB } from '../data/db';
import type { Platform } from './types';

/** Navegador y PWA. */
export const platform: Platform = {
  async openRepositories() {
    const repos = createRepositories(await openAppDB());
    // Pide al navegador que no borre los datos locales bajo presión de espacio.
    void navigator.storage?.persist?.().catch(() => false);
    return repos;
  },
  storageHelp: 'Verifica que el navegador permita el almacenamiento local (IndexedDB) y que no estés en modo privado.',
  /** Descarga generada en el dispositivo, sin pasar por ningún servidor. */
  async saveFile({ name, content, mimeType }) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return '';
  },
  backupFileTypes: 'application/json,.json',
};
