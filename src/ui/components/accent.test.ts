import { describe, expect, it } from 'vitest';
import { seedAccounts, seedPaymentMethods } from '../../domain/seed';
import { ACCENTS, accentFor } from './accent';
import { contrastRatio, INK, readableTextOn } from './color';

describe('colores de cuentas y métodos', () => {
  it('las cuentas y los métodos iniciales no repiten color dentro de su lista', () => {
    const now = new Date().toISOString();
    for (const list of [seedAccounts(now), seedPaymentMethods(now)]) {
      expect(new Set(list.map((i) => accentFor(i.id))).size).toBe(list.length);
    }
  });

  it('un id personalizado recibe siempre el mismo color de la paleta', () => {
    expect(accentFor('x-123')).toBe(accentFor('x-123'));
    expect(ACCENTS).toContain(accentFor('x-123'));
  });

  it('el texto tinta es legible sobre todos los acentos (AA)', () => {
    for (const color of ACCENTS) {
      expect(readableTextOn(color)).toBe(INK);
      expect(contrastRatio(color, INK)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
