import { useMemo } from 'react';
import type { Account, Category, Expense, PaymentMethod } from '../domain/types';
import { useApp } from './AppContext';

const FALLBACK_CATEGORY: Category = {
  id: '',
  name: 'Sin categoría',
  icon: 'help',
  color: '#94a3b8',
  archived: false,
  order: 0,
  subcategories: [],
  createdAt: '',
  updatedAt: '',
};

/** Acceso rápido por id a los catálogos, con valores de respaldo para datos huérfanos. */
export function useLookups() {
  const { data } = useApp();
  return useMemo(() => {
    const categories = new Map(data.categories.map((c) => [c.id, c]));
    const accounts = new Map(data.accounts.map((a) => [a.id, a]));
    const methods = new Map(data.paymentMethods.map((m) => [m.id, m]));
    return {
      category: (id: string): Category => categories.get(id) ?? FALLBACK_CATEGORY,
      account: (id: string): Account | undefined => accounts.get(id),
      paymentMethod: (id: string): PaymentMethod | undefined => methods.get(id),
      subcategoryName: (e: Expense): string | undefined =>
        categories.get(e.categoryId)?.subcategories.find((s) => s.id === e.subcategoryId)?.name,
    };
  }, [data.categories, data.accounts, data.paymentMethods]);
}
