import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { csvCell, expensesToCsv } from './csv';

const catalogs = seedCatalogs();

/** Divide el CSV en filas (sin BOM ni la línea vacía final). */
const rows = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);

describe('expensesToCsv', () => {
  it('incluye BOM, encabezados y una fila por gasto con nombres legibles', () => {
    const csv = expensesToCsv(
      [makeExpense({ amount: 18000, date: '2026-12-10', time: '12:30', description: 'Almuerzo', note: 'con Ana' })],
      catalogs,
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(rows(csv)).toEqual([
      'Fecha;Hora;Valor;Descripción;Categoría;Subcategoría;Cuenta;Método de pago;Nota;Recurrente',
      '2026-12-10;12:30;18000;Almuerzo;Alimentación;Almuerzo;Nequi;Pago móvil;con Ana;No',
    ]);
  });

  it('respeta el orden recibido, la subcategoría vacía y marca los recurrentes', () => {
    const csv = expensesToCsv(
      [
        makeExpense({ description: 'B', subcategoryId: null, recurringId: 'r1' }),
        makeExpense({ description: 'A' }),
      ],
      catalogs,
      ',',
    );
    const [, first, second] = rows(csv);
    expect(first).toBe('2026-12-10,12:30,18000,B,Alimentación,,Nequi,Pago móvil,,Sí');
    expect(second?.split(',')[3]).toBe('A');
  });

  it('solo encabezados si no hay gastos', () => {
    expect(rows(expensesToCsv([], catalogs))).toHaveLength(1);
  });
});

describe('csvCell', () => {
  it('entrecomilla separadores, comillas y saltos de línea', () => {
    expect(csvCell('Pan; leche', ';')).toBe('"Pan; leche"');
    expect(csvCell('Pan; leche', ',')).toBe('Pan; leche');
    expect(csvCell('Dijo "hola"', ';')).toBe('"Dijo ""hola"""');
    expect(csvCell('línea 1\nlínea 2', ';')).toBe('"línea 1\nlínea 2"');
    expect(csvCell(1250000, ';')).toBe('1250000');
  });

  it('neutraliza fórmulas (inyección CSV)', () => {
    expect(csvCell('=HYPERLINK("x")', ',')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+57 300', ';')).toBe("'+57 300");
    expect(csvCell('-descuento', ';')).toBe("'-descuento");
    expect(csvCell('@suma', ';')).toBe("'@suma");
  });
});
