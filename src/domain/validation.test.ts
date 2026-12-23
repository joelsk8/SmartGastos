import { describe, expect, it } from 'vitest';
import { expenseInput, makeExpense, seedCatalogs } from '../test/fixtures';
import { normalizeExpenseInput, validateCatalogName, validateExpense } from './validation';

describe('validateExpense', () => {
  const catalogs = seedCatalogs();

  it('acepta un gasto válido', () => {
    expect(validateExpense(expenseInput(), catalogs)).toEqual({});
  });

  it('acepta gastos sin subcategoría ni nota', () => {
    expect(validateExpense(expenseInput({ subcategoryId: null, note: '' }), catalogs)).toEqual({});
  });

  it('exige valor entero positivo', () => {
    expect(validateExpense(expenseInput({ amount: 0 }), catalogs).amount).toBeDefined();
    expect(validateExpense(expenseInput({ amount: -5 }), catalogs).amount).toBeDefined();
    expect(validateExpense(expenseInput({ amount: 10.5 }), catalogs).amount).toBeDefined();
    expect(validateExpense(expenseInput({ amount: 1e13 }), catalogs).amount).toBeDefined();
  });

  it('exige descripción, fecha y hora válidas', () => {
    const errors = validateExpense(expenseInput({ description: '', date: '2026-02-30', time: '25:00' }), catalogs);
    expect(Object.keys(errors).sort()).toEqual(['date', 'description', 'time']);
    expect(validateExpense(expenseInput({ description: 'x'.repeat(121) }), catalogs).description).toBeDefined();
  });

  it('verifica referencias a catálogos', () => {
    const errors = validateExpense(
      expenseInput({ categoryId: 'nope', accountId: 'nope', paymentMethodId: 'nope' }),
      catalogs,
    );
    expect(Object.keys(errors).sort()).toEqual(['accountId', 'categoryId', 'paymentMethodId']);
  });

  it('rechaza subcategorías de otra categoría', () => {
    const errors = validateExpense(expenseInput({ subcategoryId: 'cat-transporte--gasolina' }), catalogs);
    expect(errors.subcategoryId).toBeDefined();
  });

  it('rechaza elementos archivados en gastos nuevos pero los permite si el original ya los tenía', () => {
    const archived = seedCatalogs();
    archived.accounts = archived.accounts.map((a) => (a.id === 'acc-nequi' ? { ...a, archived: true } : a));
    expect(validateExpense(expenseInput(), archived).accountId).toBe('La cuenta está archivada');
    const original = makeExpense({ accountId: 'acc-nequi' });
    expect(validateExpense(expenseInput(), archived, original)).toEqual({});
  });

  it('limita la nota', () => {
    expect(validateExpense(expenseInput({ note: 'x'.repeat(501) }), catalogs).note).toBeDefined();
  });
});

describe('normalizeExpenseInput', () => {
  it('recorta espacios y normaliza la subcategoría vacía', () => {
    const result = normalizeExpenseInput(expenseInput({ description: '  Café   con  pan ', note: ' hola ', subcategoryId: '' }));
    expect(result.description).toBe('Café con pan');
    expect(result.note).toBe('hola');
    expect(result.subcategoryId).toBeNull();
  });
});

describe('validateCatalogName', () => {
  const siblings = [
    { id: '1', name: 'Nequi' },
    { id: '2', name: 'Educación' },
  ];

  it('exige nombre y longitud máxima', () => {
    expect(validateCatalogName('  ', siblings)).toBe('Escribe un nombre');
    expect(validateCatalogName('x'.repeat(41), siblings)).toMatch(/Máximo/);
  });

  it('detecta duplicados sin importar mayúsculas ni tildes', () => {
    expect(validateCatalogName('nequi', siblings)).toMatch(/Ya existe/);
    expect(validateCatalogName('EDUCACION', siblings)).toMatch(/Ya existe/);
    expect(validateCatalogName('Nequi', siblings, '1')).toBeNull();
    expect(validateCatalogName('Daviplata', siblings)).toBeNull();
  });
});
