import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { createBackup, parseBackup } from './backup';
import { DomainError } from './errors';

const NOW = '2026-01-01T00:00:00.000Z';
const budget = (overrides: Record<string, unknown> = {}) => ({
  id: 'b1', categoryId: 'cat-alimentacion', amount: 500000, period: 'month', active: true, createdAt: NOW, updatedAt: NOW, ...overrides,
});

function validBackup() {
  return JSON.parse(JSON.stringify(createBackup({ ...seedCatalogs(), expenses: [makeExpense(), makeExpense({ subcategoryId: null })], budgets: [] })));
}

describe('parseBackup', () => {
  it('acepta un respaldo válido', () => {
    const parsed = parseBackup(validBackup());
    expect(parsed.data.expenses).toHaveLength(2);
    expect(parsed.data.categories).toHaveLength(13);
  });

  it('rechaza archivos que no son de SmartGastos', () => {
    expect(() => parseBackup({ foo: 1 })).toThrow(DomainError);
    expect(() => parseBackup(null)).toThrow(/no es un archivo/);
  });

  it('rechaza versiones futuras', () => {
    expect(() => parseBackup({ ...validBackup(), schemaVersion: 99 })).toThrow(/versión/);
  });

  it('rechaza referencias rotas', () => {
    const backup = validBackup();
    backup.data.expenses[0].categoryId = 'no-existe';
    expect(() => parseBackup(backup)).toThrow(/categoría/i);
  });

  it('rechaza ids duplicados y campos inválidos', () => {
    const dup = validBackup();
    dup.data.expenses[1].id = dup.data.expenses[0].id;
    expect(() => parseBackup(dup)).toThrow(/repetido/);

    const bad = validBackup();
    bad.data.expenses[0].amount = '18000';
    expect(() => parseBackup(bad)).toThrow(/valor/);

    const color = validBackup();
    color.data.categories[0].color = 'rojo';
    expect(() => parseBackup(color)).toThrow(/color/);
  });
});

describe('respaldos v2 (presupuestos y método por defecto)', () => {
  it('incluye presupuestos y método por defecto de las cuentas', () => {
    const backup = validBackup();
    backup.data.budgets = [budget(), budget({ id: 'b2', categoryId: null, period: 'year' })];
    const parsed = parseBackup(backup);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.data.budgets).toHaveLength(2);
    expect(parsed.data.accounts.find((a) => a.id === 'acc-nequi')?.defaultPaymentMethodId).toBe('pm-pago-movil');
  });

  it('rechaza presupuestos inválidos o duplicados', () => {
    const badCategory = validBackup();
    badCategory.data.budgets = [budget({ categoryId: 'nope' })];
    expect(() => parseBackup(badCategory)).toThrow(/presupuesto/);

    const duplicated = validBackup();
    duplicated.data.budgets = [budget(), budget({ id: 'b2' })];
    expect(() => parseBackup(duplicated)).toThrow(/Ya existe/);

    const badAmount = validBackup();
    badAmount.data.budgets = [budget({ amount: -1 })];
    expect(() => parseBackup(badAmount)).toThrow(/presupuesto/);
  });

  it('rechaza un método por defecto inexistente', () => {
    const backup = validBackup();
    backup.data.accounts[0].defaultPaymentMethodId = 'no-existe';
    expect(() => parseBackup(backup)).toThrow(/método por defecto/);
  });

  it('acepta respaldos v1 de la Fase 1 (sin presupuestos ni método por defecto)', () => {
    const v1 = validBackup();
    v1.schemaVersion = 1;
    delete v1.data.budgets;
    for (const a of v1.data.accounts) delete a.defaultPaymentMethodId;
    const parsed = parseBackup(v1);
    expect(parsed.data.budgets).toEqual([]);
    expect(parsed.data.accounts.every((a) => a.defaultPaymentMethodId === null)).toBe(true);
  });
});