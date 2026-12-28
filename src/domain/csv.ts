import { computeBudgetStatus, BUDGET_PERIOD_LABELS } from './budgets';
import { computePosition, RECEIVABLE_STATE_LABELS } from './ledger';
import { ACCOUNT_KIND_LABELS, INCOME_TYPE_LABELS } from './moneyRecords';
import type { Budget, Catalogs, Expense, ID, ISODate, MoneyRecords } from './types';

/**
 * `;` es el separador que Excel usa con la configuración regional de Colombia
 * (y el resto de países con coma decimal); `,` sirve para Excel en inglés.
 * Google Sheets detecta ambos al importar.
 */
export type CsvSeparator = ';' | ',';

export const CSV_SEPARATORS: Array<{ id: CsvSeparator; label: string }> = [
  { id: ';', label: 'Punto y coma (Excel en español)' },
  { id: ',', label: 'Coma (Excel en inglés)' },
];

export const CSV_COLUMNS = [
  'Fecha',
  'Hora',
  'Valor',
  'Descripción',
  'Categoría',
  'Subcategoría',
  'Cuenta',
  'Método de pago',
  'Nota',
  'Recurrente',
] as const;

/** Marca BOM: hace que Excel lea el archivo como UTF-8 (tildes y ñ correctas). */
const BOM = '\uFEFF';

/**
 * Escapa una celda: comillas si contiene separador, comillas o saltos de
 * línea; y anula fórmulas (=, +, -, @) para que una descripción no se
 * ejecute como fórmula al abrir el archivo (inyección CSV).
 */
export function csvCell(value: string | number, separator: CsvSeparator): string {
  if (typeof value === 'number') return String(value);
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

type Cell = string | number;

function toCsv(columns: readonly string[], rows: readonly Cell[][], separator: CsvSeparator): string {
  const lines = [columns, ...rows].map((row) => row.map((cell) => csvCell(cell, separator)).join(separator));
  return BOM + lines.join('\r\n') + '\r\n';
}

/**
 * Convierte gastos a CSV (en el orden recibido). Valores en pesos enteros sin
 * separador de miles, fecha `YYYY-MM-DD` y hora `HH:mm` para que la hoja de
 * cálculo los reconozca como número y fecha.
 */
export function expensesToCsv(expenses: readonly Expense[], catalogs: Catalogs, separator: CsvSeparator = ';'): string {
  const categories = new Map(catalogs.categories.map((c) => [c.id, c]));
  const accounts = new Map(catalogs.accounts.map((a) => [a.id, a.name]));
  const methods = new Map(catalogs.paymentMethods.map((m) => [m.id, m.name]));
  const rows = expenses.map((e) => {
    const category = categories.get(e.categoryId);
    const sub = category?.subcategories.find((s) => s.id === e.subcategoryId);
    return [
      e.date,
      e.time,
      e.amount,
      e.description,
      category?.name ?? '',
      sub?.name ?? '',
      accounts.get(e.accountId) ?? '',
      methods.get(e.paymentMethodId) ?? '',
      e.note,
      e.recurringId ? 'Sí' : 'No',
    ];
  });
  return toCsv(CSV_COLUMNS, rows, separator);
}

export type CsvDataset = 'expenses' | 'incomes' | 'movements' | 'accounts' | 'cards' | 'cardPayments' | 'transfers' | 'receivables' | 'collections' | 'budgets';

/** Hojas que se pueden exportar: nombre y parte del archivo. */
export const CSV_DATASETS: Array<{ id: CsvDataset; label: string; file: string }> = [
  { id: 'expenses', label: 'Gastos', file: 'gastos' },
  { id: 'incomes', label: 'Ingresos', file: 'ingresos' },
  { id: 'movements', label: 'Movimientos', file: 'movimientos' },
  { id: 'accounts', label: 'Cuentas', file: 'cuentas' },
  { id: 'cards', label: 'Tarjetas y deudas', file: 'tarjetas' },
  { id: 'cardPayments', label: 'Pagos de tarjetas', file: 'pagos-tarjetas' },
  { id: 'transfers', label: 'Transferencias', file: 'transferencias' },
  { id: 'receivables', label: 'Por cobrar', file: 'por-cobrar' },
  { id: 'collections', label: 'Cobros', file: 'cobros' },
  { id: 'budgets', label: 'Presupuestos', file: 'presupuestos' },
];

export type ExportData = Catalogs & MoneyRecords & { budgets: Budget[] };

/** CSV de una hoja completa y su número de filas. */
export function datasetToCsv(dataset: CsvDataset, data: ExportData, today: ISODate, separator: CsvSeparator = ';'): { csv: string; rows: number } {
  if (dataset === 'expenses') return { csv: expensesToCsv(data.expenses, data, separator), rows: data.expenses.length };
  const { columns, rows } = datasetTable(dataset, data, today);
  return { csv: toCsv(columns, rows, separator), rows: rows.length };
}

function datasetTable(dataset: Exclude<CsvDataset, 'expenses'>, data: ExportData, today: ISODate): { columns: string[]; rows: Cell[][] } {
  const accounts = new Map(data.accounts.map((a) => [a.id, a]));
  const accountName = (id: ID | null) => (id && accounts.get(id)?.name) || '';
  const receivables = new Map(data.receivables.map((r) => [r.id, r]));
  const status = (archived: boolean) => (archived ? 'Archivada' : 'Activa');

  switch (dataset) {
    case 'incomes':
      return {
        columns: ['Fecha', 'Valor', 'Descripción', 'Tipo', 'Cuenta'],
        rows: data.incomes.map((i) => [i.date, i.amount, i.description, i.type ? INCOME_TYPE_LABELS[i.type] : '', accountName(i.accountId)]),
      };
    case 'movements': {
      // Los dos últimos valores separan el efecto real: un gasto con tarjeta sube la deuda, no baja el dinero.
      const rows: Cell[][] = [
        ...data.expenses.map((e) => {
          const credit = accounts.get(e.accountId)?.kind === 'credit';
          return [e.date, 'Gasto', e.description, accountName(e.accountId), '', e.amount, credit ? 0 : -e.amount, credit ? e.amount : 0];
        }),
        ...data.incomes.map((i) => [i.date, 'Ingreso', i.description, '', accountName(i.accountId), i.amount, i.amount, 0]),
        ...data.cardPayments.map((p) => [p.date, 'Pago de tarjeta', `Pago ${accountName(p.cardId)}`, accountName(p.accountId), accountName(p.cardId), p.amount, -p.amount, -p.amount]),
        // Entre cuentas propias: el dinero cambia de lugar, no de cantidad.
        ...data.transfers.map((t) => [t.date, 'Transferencia', t.note, accountName(t.fromAccountId), accountName(t.toAccountId), t.amount, 0, 0]),
        ...data.receivables.map((r) => [r.date, 'Por cobrar', `${r.person}: ${r.concept}`, accountName(r.sourceAccountId), '', r.amount, r.sourceAccountId ? -r.amount : 0, 0]),
        ...data.collections.map((c) => {
          const r = receivables.get(c.receivableId);
          return [c.date, 'Cobro', r ? `${r.person}: ${r.concept}` : '', '', accountName(c.accountId), c.amount, c.amount, 0];
        }),
      ];
      return {
        columns: ['Fecha', 'Tipo', 'Descripción', 'Cuenta de origen', 'Cuenta de destino', 'Valor', 'Cambio en disponible', 'Cambio en deuda'],
        rows: rows.sort((a, b) => String(b[0]).localeCompare(String(a[0]))),
      };
    }
    case 'accounts': {
      const position = computePosition(data.accounts, data, today);
      const balances = new Map<ID, number | null>([
        ...position.assets.map((s) => [s.account.id, s.balance] as const),
        ...position.cards.map((c) => [c.account.id, 0 - c.debt] as const),
      ]);
      return {
        columns: ['Cuenta', 'Tipo', 'Saldo actual', 'Estado'],
        rows: data.accounts.map((a) => [a.name, ACCOUNT_KIND_LABELS[a.kind], balances.get(a.id) ?? '', status(a.archived)]),
      };
    }
    case 'cards':
      return {
        columns: ['Tarjeta', 'Deuda pendiente', 'Total pagado', 'Próximo vencimiento', 'Estado'],
        rows: computePosition(data.accounts, data, today).cards.map((c) => [
          c.account.name,
          c.debt,
          c.payments.reduce((sum, p) => sum + p.amount, 0),
          c.nextDue ?? '',
          status(c.account.archived),
        ]),
      };
    case 'cardPayments':
      return {
        columns: ['Fecha', 'Valor', 'Tarjeta', 'Cuenta de origen'],
        rows: data.cardPayments.map((p) => [p.date, p.amount, accountName(p.cardId), accountName(p.accountId)]),
      };
    case 'transfers':
      return {
        columns: ['Fecha', 'Valor', 'Cuenta de origen', 'Cuenta de destino', 'Nota'],
        rows: data.transfers.map((t) => [t.date, t.amount, accountName(t.fromAccountId), accountName(t.toAccountId), t.note]),
      };
    case 'receivables':
      return {
        columns: ['Fecha', 'Persona', 'Concepto', 'Valor', 'Cobrado', 'Pendiente', 'Estado', 'Cuenta esperada', 'Salió de'],
        rows: computePosition(data.accounts, data, today).receivables.map(({ receivable: r, collected, pending, state }) => [
          r.date, r.person, r.concept, r.amount, collected, pending, RECEIVABLE_STATE_LABELS[state], accountName(r.accountId), accountName(r.sourceAccountId),
        ]),
      };
    case 'collections':
      return {
        columns: ['Fecha', 'Persona', 'Concepto', 'Valor', 'Cuenta de destino'],
        rows: data.collections.map((c) => {
          const r = receivables.get(c.receivableId);
          return [c.date, r?.person ?? '', r?.concept ?? '', c.amount, accountName(c.accountId)];
        }),
      };
    case 'budgets':
      return {
        columns: ['Aplica a', 'Período', 'Límite', 'Gastado', 'Restante', 'Porcentaje usado', 'Proyección', 'Días restantes', 'Estado'],
        rows: data.budgets.map((b) => {
          const s = computeBudgetStatus(b, data.expenses, today);
          return [
            b.categoryId === null ? 'Total general' : (data.categories.find((c) => c.id === b.categoryId)?.name ?? ''),
            BUDGET_PERIOD_LABELS[b.period], b.amount, s.spent, s.remaining, Math.round(s.ratio * 100), s.projected, s.daysLeft, b.active ? 'Activo' : 'Desactivado',
          ];
        }),
      };
  }
}
