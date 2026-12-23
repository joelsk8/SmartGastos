import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { EMPTY_FILTER, filterExpenses, groupByDate, isFilterActive, sortExpenses } from './filters';

const catalogs = seedCatalogs();
const lunch = makeExpense({ description: 'Almuerzo corrientazo', amount: 15000, date: '2026-12-10', time: '12:30' });
const taxi = makeExpense({
  description: 'Taxi al aeropuerto',
  amount: 45000,
  date: '2026-12-11',
  time: '06:00',
  categoryId: 'cat-transporte',
  subcategoryId: 'cat-transporte--taxi-y-apps',
  accountId: 'acc-efectivo',
  paymentMethodId: 'pm-efectivo',
  note: 'Vuelo a Bogotá',
});
const coffee = makeExpense({ description: 'Café', amount: 5000, date: '2026-12-10', time: '08:00', subcategoryId: null });
const all = [lunch, taxi, coffee];

describe('filterExpenses', () => {
  it('sin filtros devuelve todo', () => {
    expect(filterExpenses(all, EMPTY_FILTER, catalogs)).toHaveLength(3);
  });

  it('busca en descripción, nota, categoría y cuenta, sin tildes', () => {
    const search = (query: string) => filterExpenses(all, { ...EMPTY_FILTER, query }, catalogs).map((e) => e.id);
    expect(search('almuerzo')).toEqual([lunch.id]);
    expect(search('bogota')).toEqual([taxi.id]);
    expect(search('transporte')).toEqual([taxi.id]);
    expect(search('CAFE')).toEqual([coffee.id]);
    expect(search('nequi alimentacion')).toEqual([lunch.id, coffee.id]);
    expect(search('inexistente')).toEqual([]);
  });

  it('filtra por categoría, cuenta, método y rango', () => {
    expect(filterExpenses(all, { ...EMPTY_FILTER, categoryId: 'cat-transporte' }, catalogs)).toEqual([taxi]);
    expect(filterExpenses(all, { ...EMPTY_FILTER, accountId: 'acc-nequi' }, catalogs)).toEqual([lunch, coffee]);
    expect(filterExpenses(all, { ...EMPTY_FILTER, paymentMethodId: 'pm-efectivo' }, catalogs)).toEqual([taxi]);
    expect(filterExpenses(all, { ...EMPTY_FILTER, range: { start: '2026-12-11', end: '2026-12-31' } }, catalogs)).toEqual([taxi]);
  });

  it('detecta filtros activos', () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(isFilterActive({ ...EMPTY_FILTER, query: ' ' })).toBe(false);
    expect(isFilterActive({ ...EMPTY_FILTER, accountId: 'x' })).toBe(true);
  });
});

describe('sortExpenses', () => {
  it('ordena por fecha y hora', () => {
    expect(sortExpenses(all, 'date-desc').map((e) => e.id)).toEqual([taxi.id, lunch.id, coffee.id]);
    expect(sortExpenses(all, 'date-asc').map((e) => e.id)).toEqual([coffee.id, lunch.id, taxi.id]);
  });

  it('ordena por valor', () => {
    expect(sortExpenses(all, 'amount-desc').map((e) => e.amount)).toEqual([45000, 15000, 5000]);
    expect(sortExpenses(all, 'amount-asc').map((e) => e.amount)).toEqual([5000, 15000, 45000]);
  });

  it('no modifica la lista original', () => {
    const copy = [...all];
    sortExpenses(all, 'amount-asc');
    expect(all).toEqual(copy);
  });
});

describe('groupByDate', () => {
  it('agrupa días consecutivos con su total', () => {
    const groups = groupByDate(sortExpenses(all, 'date-desc'));
    expect(groups.map((g) => [g.date, g.total, g.items.length])).toEqual([
      ['2026-12-11', 45000, 1],
      ['2026-12-10', 20000, 2],
    ]);
  });
});
