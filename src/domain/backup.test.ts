import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../test/fixtures';
import { createBackup, parseBackup } from './backup';
import { DomainError } from './errors';

function validBackup() {
  return JSON.parse(JSON.stringify(createBackup({ ...seedCatalogs(), expenses: [makeExpense(), makeExpense({ subcategoryId: null })] })));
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
