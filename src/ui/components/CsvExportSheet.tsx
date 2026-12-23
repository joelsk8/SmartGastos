import { useEffect, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { CSV_SEPARATORS, expensesToCsv, type CsvSeparator } from '../../domain/csv';
import { errorMessage } from '../../domain/errors';
import { formatCOP } from '../../domain/money';
import type { Expense } from '../../domain/types';
import { downloadFile } from '../download';
import { ChipGroup } from './ChipGroup';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

interface CsvExportSheetProps {
  expenses: readonly Expense[];
  /** Qué se exporta: "Todos los gastos", "Filtros actuales · 1 dic – 31 dic". */
  scope: string;
  fileName: string;
  onClose(): void;
}

/** Exporta gastos a CSV para Excel o Google Sheets, con el separador elegido (se recuerda). */
export function CsvExportSheet({ expenses, scope, fileName, onClose }: CsvExportSheetProps) {
  const { data, repos, notify } = useApp();
  const [separator, setSeparator] = useState<CsvSeparator>(';');
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);

  useEffect(() => {
    void repos.settings.getCsvSeparator().then(setSeparator);
  }, [repos]);

  const exportCsv = async () => {
    try {
      downloadFile(fileName, expensesToCsv(expenses, data, separator), 'text/csv;charset=utf-8');
      await repos.settings.setCsvSeparator(separator);
      notify(`CSV exportado (${expenses.length} ${expenses.length === 1 ? 'gasto' : 'gastos'})`);
      onClose();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <Sheet
      title="Exportar CSV"
      size="small"
      onClose={onClose}
      footer={
        <button type="button" className="button button-primary button-grow" onClick={() => void exportCsv()} disabled={expenses.length === 0}>
          <Icon name="download" size={18} /> Descargar CSV
        </button>
      }
    >
      <div className="form">
        <p className="card-note" data-testid="csv-scope">
          <strong>{scope}</strong>
          <br />
          {expenses.length} {expenses.length === 1 ? 'gasto' : 'gastos'} · {formatCOP(total)}
        </p>
        <ChipGroup
          label="Separador"
          options={CSV_SEPARATORS.map((s) => ({ id: s.id, label: s.label }))}
          value={separator}
          onChange={(id) => setSeparator(id as CsvSeparator)}
        />
        <p className="field-hint">
          Incluye fecha, hora, valor, descripción, categoría, subcategoría, cuenta, método de pago, nota y si es recurrente. Google
          Sheets acepta ambos separadores (Archivo → Importar).
        </p>
      </div>
    </Sheet>
  );
}
