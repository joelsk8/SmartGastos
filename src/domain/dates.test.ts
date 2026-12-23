import { describe, expect, it } from 'vitest';
import { addDays, diffDays, elapsedDays, formatDayHeader, isValidISODate, isValidTime, resolvePeriod } from './dates';

// Martes 23 de diciembre de 2026, 15:00 hora local.
const NOW = new Date(2026, 11, 23, 15, 0);

describe('validaciones de fecha y hora', () => {
  it('valida fechas reales', () => {
    expect(isValidISODate('2026-12-23')).toBe(true);
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('23/12/2026')).toBe(false);
  });

  it('valida horas HH:mm', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('9:30')).toBe(false);
  });
});

describe('aritmética de fechas', () => {
  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('calcula diferencias en días', () => {
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
    expect(diffDays('2026-12-23', '2026-12-23')).toBe(0);
  });
});

describe('resolvePeriod', () => {
  it('hoy', () => {
    expect(resolvePeriod({ preset: 'today' }, NOW)).toEqual({ start: '2026-12-23', end: '2026-12-23' });
  });

  it('semana de lunes a domingo', () => {
    expect(resolvePeriod({ preset: 'week' }, NOW)).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  it('mes actual y anterior', () => {
    expect(resolvePeriod({ preset: 'month' }, NOW)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(resolvePeriod({ preset: 'lastMonth' }, NOW)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(resolvePeriod({ preset: 'lastMonth' }, new Date(2026, 0, 10))).toEqual({ start: '2025-12-01', end: '2025-12-31' });
  });

  it('año', () => {
    expect(resolvePeriod({ preset: 'year' }, NOW)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  });

  it('personalizado: ordena el rango y tolera datos inválidos', () => {
    expect(resolvePeriod({ preset: 'custom', custom: { start: '2026-12-10', end: '2026-12-01' } }, NOW)).toEqual({
      start: '2026-12-01',
      end: '2026-12-10',
    });
    expect(resolvePeriod({ preset: 'custom' }, NOW)).toEqual({ start: '2026-12-23', end: '2026-12-23' });
  });
});

describe('elapsedDays', () => {
  it('cuenta hasta hoy en el período actual y el rango completo en otros', () => {
    expect(elapsedDays({ start: '2026-12-01', end: '2026-12-31' }, '2026-12-23')).toBe(23);
    expect(elapsedDays({ start: '2026-11-01', end: '2026-11-30' }, '2026-12-23')).toBe(30);
  });
});

describe('formatDayHeader', () => {
  it('usa Hoy y Ayer', () => {
    expect(formatDayHeader('2026-12-23', '2026-12-23')).toBe('Hoy');
    expect(formatDayHeader('2026-12-22', '2026-12-23')).toBe('Ayer');
    expect(formatDayHeader('2026-12-20', '2026-12-23')).toMatch(/^Domingo/);
  });
});
