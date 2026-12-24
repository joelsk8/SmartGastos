import { describe, expect, it } from 'vitest';
import { seedAccounts, seedCategories, seedPaymentMethods } from '../../domain/seed';
import { ACCOUNT_ICON_KEYS, CATEGORY_ICON_KEYS, ENTITY_ICONS, METHOD_ICON_KEYS, resolveEntityIcon } from './EntityIcon';

describe('íconos de categorías, cuentas y métodos', () => {
  it('los datos iniciales usan claves de ícono válidas (sin emojis)', () => {
    const now = new Date().toISOString();
    for (const item of [...seedCategories(now), ...seedAccounts(now), ...seedPaymentMethods(now)]) {
      expect(Object.keys(ENTITY_ICONS), item.name).toContain(item.icon);
    }
  });

  it('los emojis guardados por versiones anteriores se muestran como su ícono', () => {
    expect(resolveEntityIcon('🍽️')).toBe('utensils');
    expect(resolveEntityIcon('🍽')).toBe('utensils');
    expect(resolveEntityIcon('🚌')).toBe('bus');
    expect(resolveEntityIcon('📚')).toBe('graduation-cap');
    expect(resolveEntityIcon('🏦')).toBe('landmark');
    expect(resolveEntityIcon('🔄')).toBe('arrow-left-right');
    expect(resolveEntityIcon('✈️')).toBe('plane');
  });

  it('valores desconocidos usan el ícono de respaldo, nunca el texto', () => {
    expect(resolveEntityIcon('💜')).toBe('package');
    expect(resolveEntityIcon('💜', 'wallet')).toBe('wallet');
    expect(resolveEntityIcon('')).toBe('package');
    expect(resolveEntityIcon(undefined, 'credit-card')).toBe('credit-card');
    expect(resolveEntityIcon('landmark')).toBe('landmark');
  });

  it('las opciones de los selectores existen', () => {
    for (const key of [...CATEGORY_ICON_KEYS, ...ACCOUNT_ICON_KEYS, ...METHOD_ICON_KEYS]) expect(ENTITY_ICONS[key]).toBeDefined();
  });
});
