import { useEffect, useState } from 'react';
import { platform } from '@platform';
import { useApp } from '../../app/AppContext';
import { CSV_DATASETS, CSV_SEPARATORS, datasetToCsv, expensesToCsv, type CsvDataset, type CsvSeparator } from '../../domain/csv';
import { errorMessage } from '../../domain/errors';
import { formatCOP } from '../../domain/money';
import type { Expense } from '../../domain/types';
import { ChipGroup } from './ChipGroup';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

interface CsvExportSheetProps {
  expenses: readonly Expense[];
  /** Qué se exporta: "Todos los gastos", "Filtros actuales · 1 dic – 31 dic". */
  scope: string;
  fileName: string;
  /** Permite elegir otras hojas además de los gastos (ingresos, movimientos, tarjetas…). */
  allDatasets?: boolean;
  onClose(): void;
}

/** Exporta gastos a CSV para Excel o Google Sheets, con el separador elegido (se recuerda). */
export function CsvExportSheet({ expenses, scope, fileName, allDatasets = false, onClose }: CsvExportSheetProps) {
  const { data, repos, notify, today } = useApp();
  const [dataset, setDataset] = useState<CsvDataset>('expenses');
  const [separator, setSeparator] = useState<CsvSeparator>(';');
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);

  const selected = CSV_DATASETS.find((d) => d.id === dataset);
  const isExpenses = dataset === 'expenses';
  const rows = isExpenses ? expenses.length : datasetToCsv(dataset, data, today).rows;
  const countText = isExpenses ? `${rows} ${rows === 1 ? 'gasto' : 'gastos'}` : `${rows} ${rows === 1 ? 'fila' : 'filas'}`;

  useEffect(() => {
    void repos.settings.getCsvSeparator().then(setSeparator);
  }, [repos]);

  const exportCsv = async () => {
    try {
      const csv = isExpenses ? expensesToCsv(expenses, data, separator) : datasetToCsv(dataset, data, today, separator).csv;
      const saved = await platform.saveFile({
        name: isExpenses ? fileName : `smartgastos-${selected?.file}-${today}.csv`,
        content: csv,
        mimeType: 'text/csv;charset=utf-8',
      });
      await repos.settings.setCsvSeparator(separator);
      if (saved === null) return;
      notify(saved ? `CSV guardado en ${saved}` : `CSV exportado (${countText})`);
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
        <button type="button" className="button button-primary button-grow" onClick={() => void exportCsv()} disabled={rows === 0}>
          <Icon name="download" size={18} /> Descargar CSV
        </button>
      }
    >
      <div className="form">
        {allDatasets && (
          <ChipGroup
            label="Qué exportar"
            options={CSV_DATASETS.map((d) => ({ id: d.id, label: d.label }))}
            value={dataset}
            onChange={(id) => setDataset(id as CsvDataset)}
          />
        )}
        <p className="card-note" data-testid="csv-scope">
          <strong>{isExpenses ? scope : selected?.label}</strong>
          <br />
          {countText}
          {isExpenses && ` · ${formatCOP(total)}`}
        </p>
        <ChipGroup
          label="Separador"
          options={CSV_SEPARATORS.map((s) => ({ id: s.id, label: s.label }))}
          value={separator}
          onChange={(id) => setSeparator(id as CsvSeparator)}
        />
        <p className="field-hint">
          {isExpenses && 'Incluye fecha, hora, valor, descripción, categoría, subcategoría, cuenta, método de pago, nota y si es recurrente. '}
          Google Sheets acepta ambos separadores (Archivo → Importar).
        </p>
      </div>
    </Sheet>
  );
}
