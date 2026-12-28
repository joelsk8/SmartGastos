import { useRef, useState, type ChangeEvent } from 'react';
import { platform } from '@platform';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { todayISO } from '../../domain/dates';
import { errorMessage } from '../../domain/errors';
import { CsvExportSheet } from '../components/CsvExportSheet';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';

export function BackupScreen() {
  const { repos, data, refresh, notify, confirm } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const exportData = async () => {
    try {
      const backup = await repos.backup.exportAll();
      const saved = await platform.saveFile({ name: `smartgastos-${todayISO()}.json`, content: JSON.stringify(backup, null, 2), mimeType: 'application/json' });
      if (saved !== null) notify(saved ? `Respaldo guardado en ${saved}` : 'Respaldo exportado');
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
        message:
          'Se reemplazarán TODOS los datos actuales (gastos, ingresos, transferencias, pagos de tarjetas, por cobrar, categorías, cuentas, métodos, presupuestos, recurrentes y vocabulario) por los del archivo. ¿Continuar?',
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
      <Card>
        <div className="card-lead">
          <span className="disc" style={{ background: 'var(--mint)', color: 'var(--on-block)' }} aria-hidden="true">
            <Icon name="download" />
          </span>
          <div>
            <h2>Exportar respaldo</h2>
            <p className="card-note">
              Guarda un archivo JSON con tus {data.expenses.length} gastos, ingresos, transferencias, tarjetas y pagos, dinero por cobrar y toda la
              configuración: categorías, cuentas, métodos, presupuestos, gastos recurrentes y vocabulario. Sirve para restaurar o pasar tus datos a otro dispositivo.
            </p>
          </div>
        </div>
        <button type="button" className="button button-primary button-block" onClick={exportData}>
          <Icon name="download" size={18} /> Exportar JSON
        </button>
      </Card>
      <Card>
        <div className="card-lead">
          <span className="disc" style={{ background: 'var(--lilac)', color: 'var(--on-block)' }} aria-hidden="true">
            <Icon name="upload" />
          </span>
          <div>
            <h2>Importar respaldo</h2>
            <p className="card-note">
              Restaura un respaldo de SmartGastos (de cualquier versión). Se valida completo antes de importar y los datos actuales se
              reemplazan por completo.
            </p>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={platform.backupFileTypes}
          hidden
          onChange={importData}
          data-testid="import-input"
          aria-label="Archivo de respaldo"
        />
        <button type="button" className="button button-secondary button-block" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={18} /> {busy ? 'Importando…' : 'Importar JSON'}
        </button>
      </Card>
      <Card>
        <div className="card-lead">
          <span className="disc" style={{ background: 'var(--sky)', color: 'var(--on-block)' }} aria-hidden="true">
            <Icon name="file" />
          </span>
          <div>
            <h2>Hoja de cálculo</h2>
            <p className="card-note">
              Exporta gastos, ingresos, transferencias, movimientos, cuentas, tarjetas, por cobrar o presupuestos a CSV para abrirlos en Excel o Google Sheets. Para exportar solo un período o una categoría, usa
              el botón CSV en Gastos después de filtrar. El CSV no sirve para restaurar.
            </p>
          </div>
        </div>
        <button type="button" className="button button-secondary button-block" onClick={() => setExportingCsv(true)}>
          <Icon name="file" size={18} /> Exportar CSV
        </button>
      </Card>
      {exportingCsv && (
        <CsvExportSheet
          expenses={data.expenses}
          scope="Todos los gastos"
          allDatasets
          fileName={`smartgastos-gastos-${todayISO()}.csv`}
          onClose={() => setExportingCsv(false)}
        />
      )}
    </div>
  );
}
