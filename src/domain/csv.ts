import type { Catalogs, Expense } from './types';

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
    ]
      .map((cell) => csvCell(cell, separator))
      .join(separator);
  });
  return BOM + [CSV_COLUMNS.join(separator), ...rows].join('\r\n') + '\r\n';
}
