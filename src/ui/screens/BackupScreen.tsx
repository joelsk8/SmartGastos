import { useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { todayISO } from '../../domain/dates';
import { errorMessage } from '../../domain/errors';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';

export function BackupScreen() {
  const { repos, data, refresh, notify, confirm } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    try {
      const backup = await repos.backup.exportAll();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `smartgastos-${todayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Respaldo exportado');
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  const importData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error('El archivo no es un JSON válido');
      }
      const ok = await confirm({
        title: 'Importar respaldo',
        message: 'Se reemplazarán TODOS los datos actuales (gastos, categorías, cuentas y métodos) por los del archivo. ¿Continuar?',
        confirmLabel: 'Importar',
        danger: true,
      });
      if (!ok) return;
      const summary = await repos.backup.importAll(parsed);
      await refresh();
      notify(`Importados ${summary.expenses} gastos`);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <ScreenHeader title="Respaldo de datos" back={ROUTES.more} />
      <Card title="Exportar">
        <p className="card-note">
          Descarga un archivo JSON con tus {data.expenses.length} gastos, categorías, cuentas y métodos de pago.
        </p>
        <button type="button" className="button button-primary button-block" onClick={exportData}>
          <Icon name="download" size={18} /> Exportar JSON
        </button>
      </Card>
      <Card title="Importar">
        <p className="card-note">Restaura un respaldo de SmartGastos. Los datos actuales se reemplazan por completo.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} data-testid="import-input" />
        <button type="button" className="button button-secondary button-block" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={18} /> {busy ? 'Importando…' : 'Importar JSON'}
        </button>
      </Card>
    </div>
  );
}
