import { describe, expect, it } from 'vitest';
import { seedCatalogs } from '../test/fixtures';
import { nextOccurrence, pendingRecurring, recurringDueText, recurringStatus, recurringToExpenseInput, validateRecurring } from './recurring';
import type { RecurringExpense, RecurringInput } from './types';

const NOW = '2026-01-01T00:00:00.000Z';

function recurring(overrides: Partial<RecurringExpense> = {}): RecurringExpense {
  return {
    id: 'r1',
    description: 'Arriendo',
    amount: 1_200_000,
    categoryId: 'cat-hogar',
    subcategoryId: 'cat-hogar--arriendo',
    accountId: 'acc-bancolombia',
    paymentMethodId: 'pm-transferencia',
    frequency: 'month',
    nextDate: '2026-12-25',
    anchorDay: 25,
    active: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('nextOccurrence', () => {
  it('semanal suma 7 días', () => {
    expect(nextOccurrence('2026-12-28', 'week', 28)).toBe('2027-01-04');
  });

  it('mensual respeta el día de referencia aunque pase por meses cortos', () => {
    expect(nextOccurrence('2026-01-31', 'month', 31)).toBe('2026-02-28');
    expect(nextOccurrence('2026-02-28', 'month', 31)).toBe('2026-03-31');
    expect(nextOccurrence('2026-03-31', 'month', 31)).toBe('2026-04-30');
    expect(nextOccurrence('2026-12-15', 'month', 15)).toBe('2027-01-15');
  });

  it('anual, incluido el 29 de febrero', () => {
    expect(nextOccurrence('2027-03-10', 'year', 10)).toBe('2028-03-10');
    expect(nextOccurrence('2028-02-29', 'year', 29)).toBe('2029-02-28');
    expect(nextOccurrence('2031-02-28', 'year', 29)).toBe('2032-02-29');
  });
});

describe('recurringStatus y pendientes', () => {
  const today = '2026-12-23';

  it('clasifica por fecha', () => {
    expect(recurringStatus(recurring({ nextDate: '2026-12-20' }), today)).toMatchObject({ state: 'overdue', daysUntil: -3, pendingCount: 1 });
    expect(recurringStatus(recurring({ nextDate: today }), today)).toMatchObject({ state: 'due', pendingCount: 1 });
    expect(recurringStatus(recurring({ nextDate: '2026-12-30' }), today)).toMatchObject({ state: 'upcoming', pendingCount: 0 });
    expect(recurringStatus(recurring({ nextDate: '2027-01-10' }), today).state).toBe('scheduled');
    expect(recurringStatus(recurring({ active: false, nextDate: '2026-12-01' }), today).state).toBe('inactive');
  });

  it('cuenta varias ocurrencias atrasadas', () => {
    expect(recurringStatus(recurring({ nextDate: '2026-10-25', anchorDay: 25 }), today).pendingCount).toBe(2);
    expect(recurringStatus(recurring({ nextDate: '2026-12-02', frequency: 'week', anchorDay: 2 }), today).pendingCount).toBe(4);
  });

  it('pendingRecurring: solo activos vencidos o próximos, del más urgente', () => {
    const list = [
      recurring({ id: 'later', nextDate: '2027-02-01' }),
      recurring({ id: 'soon', nextDate: '2026-12-29' }),
      recurring({ id: 'late', nextDate: '2026-12-01' }),
      recurring({ id: 'off', nextDate: '2026-12-01', active: false }),
    ];
    expect(pendingRecurring(list, today).map((s) => s.recurring.id)).toEqual(['late', 'soon']);
  });

  it('textos de vencimiento', () => {
    const text = (nextDate: string) => recurringDueText(recurringStatus(recurring({ nextDate }), today));
    expect(text(today)).toBe('Vence hoy');
    expect(text('2026-12-24')).toBe('Mañana');
    expect(text('2026-12-22')).toBe('Vencido ayer');
    expect(text('2026-12-18')).toBe('Vencido hace 5 días');
    expect(text('2026-12-28')).toBe('En 5 días');
  });
});

describe('validación y conversión a gasto', () => {
  const catalogs = seedCatalogs();
  const input: RecurringInput = recurring();

  it('acepta un recurrente válido', () => {
    expect(validateRecurring(input, catalogs)).toEqual({});
  });

  it('valida valor, descripción, fecha, frecuencia y catálogos', () => {
    expect(validateRecurring({ ...input, amount: 0 }, catalogs).amount).toBeDefined();
    expect(validateRecurring({ ...input, description: '' }, catalogs).description).toBeDefined();
    expect(validateRecurring({ ...input, nextDate: '2026-02-30' }, catalogs).nextDate).toBeDefined();
    expect(validateRecurring({ ...input, frequency: 'day' as never }, catalogs).frequency).toBeDefined();
    expect(validateRecurring({ ...input, accountId: 'nope' }, catalogs).accountId).toBeDefined();
  });

  it('elementos archivados: no al crear, sí si el recurrente ya los tenía', () => {
    const archived = { ...catalogs, accounts: catalogs.accounts.map((a) => (a.id === 'acc-bancolombia' ? { ...a, archived: true } : a)) };
    expect(validateRecurring(input, archived).accountId).toMatch(/archivada/);
    expect(validateRecurring(input, archived, recurring())).toEqual({});
  });

  it('el gasto generado usa la fecha de la ocurrencia', () => {
    expect(recurringToExpenseInput(input, '2026-12-25', '08:30')).toEqual({
      amount: 1_200_000,
      description: 'Arriendo',
      date: '2026-12-25',
      time: '08:30',
      categoryId: 'cat-hogar',
      subcategoryId: 'cat-hogar--arriendo',
      accountId: 'acc-bancolombia',
      paymentMethodId: 'pm-transferencia',
      note: '',
    });
  });
});
