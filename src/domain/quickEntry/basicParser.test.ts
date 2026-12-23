import { describe, expect, it } from 'vitest';
import { seedCatalogs } from '../../test/fixtures';
import { BasicQuickEntryParser } from './basicParser';

const parser = new BasicQuickEntryParser();
const context = { ...seedCatalogs(), now: new Date(2026, 11, 23) };
const parse = (text: string) => parser.parse(text, context);

describe('BasicQuickEntryParser', () => {
  it('interpreta "18000 almuerzo nequi"', () => {
    expect(parse('18000 almuerzo nequi')).toEqual({
      amount: 18000,
      accountId: 'acc-nequi',
      categoryId: 'cat-alimentacion',
      subcategoryId: 'cat-alimentacion--almuerzo',
      description: 'Almuerzo',
    });
  });

  it('usa las palabras no reconocidas como descripción', () => {
    const result = parse('$25.000 pizza con amigos restaurantes');
    expect(result.amount).toBe(25000);
    expect(result.subcategoryId).toBe('cat-alimentacion--restaurantes');
    expect(result.description).toBe('Pizza con amigos');
  });

  it('reconoce nombres de varias palabras y sin tildes', () => {
    const result = parse('120k tarjeta credito mercado');
    expect(result.amount).toBe(120000);
    expect(result.accountId).toBe('acc-tarjeta-credito');
    expect(result.paymentMethodId).toBe('pm-tarjeta-credito');
    expect(result.subcategoryId).toBe('cat-alimentacion--mercado');
  });

  it('"efectivo" asigna cuenta y método', () => {
    const result = parse('5000 cafe efectivo');
    expect(result.accountId).toBe('acc-efectivo');
    expect(result.paymentMethodId).toBe('pm-efectivo');
    expect(result.description).toBe('Cafe');
  });

  it('reconoce categorías cuando no hay subcategoría', () => {
    const result = parse('80000 salud');
    expect(result.categoryId).toBe('cat-salud');
    expect(result.subcategoryId).toBeNull();
  });

  it('funciona sin valor y con texto vacío', () => {
    expect(parse('gasolina').amount).toBeUndefined();
    expect(parse('gasolina').categoryId).toBe('cat-transporte');
    expect(parse('   ')).toEqual({});
  });

  it('ignora elementos archivados', () => {
    const archived = {
      ...context,
      accounts: context.accounts.map((a) => (a.id === 'acc-nequi' ? { ...a, archived: true } : a)),
    };
    expect(parser.parse('1000 nequi', archived).accountId).toBeUndefined();
  });
});
