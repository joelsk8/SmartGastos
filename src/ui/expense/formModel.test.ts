import { describe, expect, it } from 'vitest';
import { makeExpense, seedCatalogs } from '../../test/fixtures';
import { applyQuickEntry, initialFormState, selectAccount, toExpenseInput, visibleOptions } from './formModel';

const catalogs = seedCatalogs();
const NOW = new Date(2026, 11, 23, 9, 5);

describe('initialFormState', () => {
  it('nuevo gasto: fecha/hora actuales y última cuenta/método usados', () => {
    const state = initialFormState(null, catalogs, { accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' }, NOW);
    expect(state).toMatchObject({
      amount: null,
      date: '2026-12-23',
      time: '09:05',
      categoryId: '',
      accountId: 'acc-nequi',
      paymentMethodId: 'pm-pago-movil',
    });
  });

  it('usa el primer elemento activo si el último usado no existe o está archivado', () => {
    const archived = { ...catalogs, accounts: catalogs.accounts.map((a) => (a.id === 'acc-efectivo' ? { ...a, archived: true } : a)) };
    const state = initialFormState(null, archived, { accountId: 'acc-efectivo', paymentMethodId: 'borrado' }, NOW);
    expect(state.accountId).toBe('acc-nequi');
    expect(state.paymentMethodId).toBe('pm-efectivo');
  });

  it('edición: copia los datos del gasto', () => {
    const expense = makeExpense({ amount: 7000, note: 'x' });
    const state = initialFormState(expense, catalogs, { accountId: null, paymentMethodId: null }, NOW);
    expect(toExpenseInput(state)).toMatchObject({ amount: 7000, note: 'x', date: expense.date });
  });
});

describe('applyQuickEntry', () => {
  it('solo sobrescribe los campos reconocidos', () => {
    const base = initialFormState(null, catalogs, { accountId: 'acc-efectivo', paymentMethodId: 'pm-efectivo' }, NOW);
    const next = applyQuickEntry({ ...base, note: 'conservar' }, { amount: 18000, categoryId: 'cat-salud' });
    expect(next).toMatchObject({ amount: 18000, categoryId: 'cat-salud', subcategoryId: null, accountId: 'acc-efectivo', note: 'conservar' });
  });
});

describe('visibleOptions', () => {
  it('oculta archivados excepto el seleccionado', () => {
    const items = [
      { id: 'a', archived: false },
      { id: 'b', archived: true },
      { id: 'c', archived: true },
    ];
    expect(visibleOptions(items, 'b').map((i) => i.id)).toEqual(['a', 'b']);
  });
});

describe('duplicar y método por defecto', () => {
  it('duplicar copia los datos con fecha y hora actuales', () => {
    const template = makeExpense({ amount: 39900, description: 'Netflix', date: '2026-11-23', time: '20:00' });
    const state = initialFormState(null, catalogs, { accountId: null, paymentMethodId: null }, NOW, template);
    expect(state).toMatchObject({ amount: 39900, description: 'Netflix', date: '2026-12-23', time: '09:05' });
  });

  it('al elegir una cuenta con método por defecto se selecciona el método', () => {
    const base = initialFormState(null, catalogs, { accountId: 'acc-efectivo', paymentMethodId: 'pm-efectivo' }, NOW);
    expect(selectAccount(base, 'acc-nequi', catalogs)).toMatchObject({ accountId: 'acc-nequi', paymentMethodId: 'pm-pago-movil' });
    // Bancolombia no tiene método por defecto: se conserva el actual.
    expect(selectAccount(base, 'acc-bancolombia', catalogs).paymentMethodId).toBe('pm-efectivo');
  });
});