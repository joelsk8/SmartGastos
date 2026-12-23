import { describe, expect, it } from 'vitest';
import { digitsToAmount, formatCOP, formatCompactCOP, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['18000', 18000],
    ['18.000', 18000],
    ['$18.000', 18000],
    ['$ 18.000', 18000],
    ['18,000', 18000],
    ['1.250.000', 1_250_000],
    ['18k', 18000],
    ['18K', 18000],
    ['18mil', 18000],
    ['18 mil', 18000],
    ['1,5k', 1500],
    ['1.5k', 1500],
    ['2m', 2_000_000],
    ['2 millones', 2_000_000],
  ])('interpreta "%s" como %i', (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });

  it.each(['', 'abc', '0', '-500', '18.00.0', 'almuerzo', '1e5', '9999999999999'])('rechaza "%s"', (text) => {
    expect(parseAmount(text)).toBeNull();
  });
});

describe('formatos', () => {
  it('formatea pesos colombianos sin decimales', () => {
    expect(formatCOP(18000).replace(/\s/g, ' ')).toBe('$ 18.000');
    expect(formatCOP(1250000).replace(/\s/g, ' ')).toBe('$ 1.250.000');
  });

  it('formatea valores compactos', () => {
    expect(formatCompactCOP(950)).toBe('$950');
    expect(formatCompactCOP(18000)).toBe('$18 k');
    expect(formatCompactCOP(1_250_000)).toBe('$1,3 M');
  });

  it('convierte el texto del campo de valor en entero', () => {
    expect(digitsToAmount('18.000')).toBe(18000);
    expect(digitsToAmount('$ 1.250')).toBe(1250);
    expect(digitsToAmount('')).toBeNull();
    expect(digitsToAmount('000')).toBeNull();
  });
});
