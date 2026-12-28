import { useCallback } from 'react';
import { useApp } from '../../app/AppContext';
import { errorMessage } from '../../domain/errors';

interface RemoveOptions {
  name: string;
  usage(): Promise<number>;
  remove(): Promise<void>;
  archive(): Promise<unknown>;
}

/** Acciones comunes de administración: ejecutar con aviso y eliminar-o-archivar. */
export function useCatalogActions() {
  const { refresh, notify, confirm } = useApp();

  const run = useCallback(
    async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
      try {
        await action();
        await refresh();
        if (success) notify(success);
        return true;
      } catch (error) {
        notify(errorMessage(error), 'error');
        return false;
      }
    },
    [refresh, notify],
  );

  /**
   * Si el elemento tiene registros, ofrece archivarlo (conserva el historial);
   * si no, pide confirmación y lo elimina definitivamente.
   */
  const removeOrArchive = useCallback(
    async ({ name, usage, remove, archive }: RemoveOptions): Promise<boolean> => {
      const count = await usage();
      if (count > 0) {
        const ok = await confirm({
          title: 'No se puede eliminar',
          message: `"${name}" tiene ${count} ${count === 1 ? 'registro asociado' : 'registros asociados'}. ¿Quieres archivarlo? Dejará de aparecer al registrar, pero se conserva en el historial.`,
          confirmLabel: 'Archivar',
        });
        return ok ? run(archive, `"${name}" archivado`) : false;
      }
      const ok = await confirm({
        title: 'Eliminar',
        message: `¿Eliminar "${name}" definitivamente?`,
        confirmLabel: 'Eliminar',
        danger: true,
      });
      return ok ? run(remove, `"${name}" eliminado`) : false;
    },
    [confirm, run],
  );

  return { run, removeOrArchive };
}
