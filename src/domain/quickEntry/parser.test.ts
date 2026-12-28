import { describe, expect, it } from 'vitest';
import { seedCatalogs } from '../../test/fixtures';
import { isCompleteQuickEntry } from './index';
import { SmartQuickEntryParser } from './parser';

const parser = new SmartQuickEntryParser();
const context = { ...seedCatalogs(), now: new Date(2026, 11, 23, 10, 0) };
const parse = (text: string, ctx = context) => parser.parse(text, ctx);
const fields = (text: string) => {
  const { matches: _m, ambiguities: _a, ...rest } = parse(text);
  return rest;
};

describe('SmartQuickEntryParser: ejemplos principales', () => {
  it('"18000 almuerzo nequi"', () => {
    expect(fields('18000 almuerzo nequi')).toEqual({
      amount: 18000,
      accountId: 'acc-nequi',
      paymentMethodId: 'pm-pago-movil', // método por defecto de Nequi
      categoryId: 'cat-alimentacion',
      subcategoryId: 'cat-alimentacion--almuerzo',
      description: 'Almuerzo',
    });
  });

  it('"25000 gasolina bancolombia"', () => {
    const result = parse('25000 gasolina bancolombia');
    expect(result).toMatchObject({
      amount: 25000,
      accountId: 'acc-bancolombia',
      categoryId: 'cat-transporte',
      subcategoryId: 'cat-transporte--gasolina',
      description: 'Gasolina',
    });
    // Bancolombia no tiene método por defecto: no se inventa.
    expect(result.paymentMethodId).toBeUndefined();
  });

  it('"12000 comida efectivo" (alias de categoría y cuenta/método a la vez)', () => {
    expect(fields('12000 comida efectivo')).toEqual({
      amount: 12000,
      accountId: 'acc-efectivo',
      paymentMethodId: 'pm-efectivo',
      categoryId: 'cat-alimentacion',
      subcategoryId: null,
      description: 'Comida',
    });
  });
});

describe('tolerancia', () => {
  it('ignora mayúsculas y tildes', () => {
    expect(parse('18.000 ALMUERZO NEQUÍ')).toMatchObject({ amount: 18000, accountId: 'acc-nequi', subcategoryId: 'cat-alimentacion--almuerzo' });
    expect(parse('5000 cafe Daviplata')).toMatchObject({ accountId: 'acc-daviplata', subcategoryId: 'cat-alimentacion--cafe-y-snacks' });
  });

  it('acepta plurales', () => {
    expect(parse('30000 medicamentos efectivo').subcategoryId).toBe('cat-salud--medicamentos');
    expect(parse('8000 empanadas').subcategoryId).toBe('cat-alimentacion--panaderia');
  });

  it('corrige un error de tipeo y lo marca para revisar', () => {
    const result = parse('25000 gasolna bancolombia');
    expect(result.subcategoryId).toBe('cat-transporte--gasolina');
    expect(result.matches.find((m) => m.field === 'category')?.certain).toBe(false);
    expect(parse('20000 almuerso neqi')).toMatchObject({ accountId: 'acc-nequi', subcategoryId: 'cat-alimentacion--almuerzo' });
  });

  it('reconoce palabras habituales', () => {
    expect(parse('15000 uber').subcategoryId).toBe('cat-transporte--taxi-y-apps');
    expect(parse('38900 netflix tc')).toMatchObject({
      subcategoryId: 'cat-suscripciones--streaming',
      accountId: 'acc-nu',
      paymentMethodId: 'pm-tarjeta-credito',
    });
    expect(parse('120000 luz').subcategoryId).toBe('cat-hogar--servicios-publicos');
  });

  it('entiende formatos de valor', () => {
    expect(parse('18k almuerzo').amount).toBe(18000);
    expect(parse('18 mil almuerzo').amount).toBe(18000);
    expect(parse('$1.250.000 arriendo').amount).toBe(1_250_000);
    expect(parse('almuerzo 18000').amount).toBe(18000);
  });

  it('no confunde cantidades pequeñas con el valor', () => {
    const result = parse('2 empanadas 5000');
    expect(result.amount).toBe(5000);
    expect(result.description).toBe('2 empanadas');
  });

  it('quita preposiciones de cuenta/método de la descripción', () => {
    expect(parse('45000 cena con amigos con nequi').description).toBe('Cena con amigos');
    expect(parse('9000 pan en efectivo').description).toBe('Pan');
  });

  it('entiende fechas relativas', () => {
    expect(parse('18000 almuerzo ayer').date).toBe('2026-12-22');
    expect(parse('18000 almuerzo anteayer').date).toBe('2026-12-21');
    expect(parse('18000 almuerzo ayer').description).toBe('Almuerzo');
  });

  it('usa el nombre de categorías creadas por el usuario', () => {
    const ctx = {
      ...context,
      categories: [
        ...context.categories,
        { ...context.categories[0]!, id: 'cat-viajes-x', name: 'Viajes Europa', subcategories: [] },
      ],
    };
    expect(parse('900000 viajes europa', ctx).categoryId).toBe('cat-viajes-x');
  });
});

describe('ambigüedades', () => {
  it('"tarjeta" sola: pregunta qué tarjeta en vez de adivinar', () => {
    const result = parse('50000 mercado tarjeta');
    expect(result.accountId).toBeUndefined();
    expect(result.paymentMethodId).toBeUndefined();
    const account = result.ambiguities.find((a) => a.field === 'account');
    expect(account?.options.map((o) => o.label).sort()).toEqual(['Nu', 'Tarjeta débito']);
    expect(result.subcategoryId).toBe('cat-alimentacion--mercado');
  });

  it('"tc" sirve para cualquier tarjeta de crédito; con varias, pregunta cuál', () => {
    const nu = context.accounts.find((a) => a.id === 'acc-nu')!;
    const visa = { ...nu, id: 'visa', name: 'Visa' };
    const only = { ...context, accounts: [...context.accounts.filter((a) => a !== nu), visa] };
    expect(parse('38900 netflix tc', only).accountId).toBe('visa');
    const both = parse('38900 netflix tc', { ...context, accounts: [...context.accounts, visa] });
    expect(both.accountId).toBeUndefined();
    expect(both.ambiguities.find((a) => a.field === 'account')?.options.map((o) => o.label).sort()).toEqual(['Nu', 'Visa']);
  });

  it('subcategorías con el mismo nombre en varias categorías', () => {
    const result = parse('60000 accesorios');
    expect(result.categoryId).toBeUndefined();
    const ambiguity = result.ambiguities.find((a) => a.field === 'category');
    expect(ambiguity?.options.map((o) => o.label).sort()).toEqual(['Mascotas › Accesorios', 'Ropa › Accesorios']);
  });

  it('varios valores grandes', () => {
    const result = parse('20000 30000 regalo');
    expect(result.amount).toBeUndefined();
    expect(result.ambiguities.find((a) => a.field === 'amount')?.options.map((o) => o.patch.amount)).toEqual([20000, 30000]);
  });
});

describe('isCompleteQuickEntry', () => {
  it('completo solo con todos los campos seguros y sin dudas', () => {
    expect(isCompleteQuickEntry(parse('18000 almuerzo nequi'))).toBe(true);
    expect(isCompleteQuickEntry(parse('12000 comida efectivo'))).toBe(true);
    expect(isCompleteQuickEntry(parse('25000 gasolina bancolombia'))).toBe(false); // sin método
    expect(isCompleteQuickEntry(parse('25000 gasolna nequi'))).toBe(false); // aproximado
    expect(isCompleteQuickEntry(parse('50000 mercado tarjeta'))).toBe(false); // ambiguo
    expect(isCompleteQuickEntry(parse('almuerzo nequi'))).toBe(false); // sin valor
  });

  it('no aplica elementos archivados', () => {
    const ctx = { ...context, accounts: context.accounts.map((a) => (a.id === 'acc-nequi' ? { ...a, archived: true } : a)) };
    expect(parse('1000 nequi', ctx).accountId).toBeUndefined();
  });

  it('texto vacío', () => {
    expect(parse('   ')).toEqual({ matches: [], ambiguities: [] });
  });
});


describe('cuenta Nu', () => {
  it('"18000 almuerzo NU" se interpreta completo (Nu + su método por defecto)', () => {
    for (const text of ['18000 almuerzo NU', '18000 almuerzo nu', '18000 almuerzo Nu', 'NU 18000 almuerzo', '18000 almuerzo nubank']) {
      const result = parse(text);
      expect(result, text).toMatchObject({
        amount: 18000,
        accountId: 'acc-nu',
        paymentMethodId: 'pm-tarjeta-credito',
        categoryId: 'cat-alimentacion',
        subcategoryId: 'cat-alimentacion--almuerzo',
        description: 'Almuerzo',
      });
      expect(isCompleteQuickEntry(result), text).toBe(true);
    }
  });

  it('el método explícito tiene prioridad y palabras parecidas no se confunden con Nu', () => {
    expect(parse('18000 almuerzo nu transferencia')).toMatchObject({ accountId: 'acc-nu', paymentMethodId: 'pm-transferencia' });
    expect(parse('45000 zapatos nuevos').accountId).toBeUndefined();
    expect(parse('9000 nueve panes').accountId).toBeUndefined();
    expect(parse('12000 menu del dia').accountId).toBeUndefined();
  });
});