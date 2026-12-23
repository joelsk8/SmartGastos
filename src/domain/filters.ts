import { isInRange } from './dates';
import { normalizeText } from './text';
import type { Catalogs, DateRange, Expense, ID, ISODate } from './types';

export interface ExpenseFilter {
  query: string;
  categoryId: ID | null;
  accountId: ID | null;
  paymentMethodId: ID | null;
  range: DateRange | null;
}

export const EMPTY_FILTER: ExpenseFilter = {
  query: '',
  categoryId: null,
  accountId: null,
  paymentMethodId: null,
  range: null,
};

export type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

export const SORT_LABELS: Record<SortKey, string> = {
  'date-desc': 'Más recientes',
  'date-asc': 'Más antiguos',
  'amount-desc': 'Mayor valor',
  'amount-asc': 'Menor valor',
};

/** Texto en el que se busca: descripción, nota, categoría, subcategoría, cuenta y método. */
function searchableText(e: Expense, catalogs: Catalogs): string {
  const category = catalogs.categories.find((c) => c.id === e.categoryId);
  const sub = category?.subcategories.find((s) => s.id === e.subcategoryId);
  const account = catalogs.accounts.find((a) => a.id === e.accountId);
  const method = catalogs.paymentMethods.find((m) => m.id === e.paymentMethodId);
  return normalizeText(
    [e.description, e.note, category?.name, sub?.name, account?.name, method?.name, String(e.amount)].join(' '),
  );
}

export function filterExpenses(expenses: readonly Expense[], filter: ExpenseFilter, catalogs: Catalogs): Expense[] {
  const terms = normalizeText(filter.query).split(' ').filter(Boolean);
  return expenses.filter((e) => {
    if (filter.categoryId && e.categoryId !== filter.categoryId) return false;
    if (filter.accountId && e.accountId !== filter.accountId) return false;
    if (filter.paymentMethodId && e.paymentMethodId !== filter.paymentMethodId) return false;
    if (filter.range && !isInRange(e.date, filter.range)) return false;
    if (terms.length) {
      const haystack = searchableText(e, catalogs);
      if (!terms.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
}

const moment = (e: Expense) => `${e.date}T${e.time}|${e.createdAt}`;

export function sortExpenses(expenses: readonly Expense[], key: SortKey): Expense[] {
  const list = [...expenses];
  switch (key) {
    case 'date-desc':
      return list.sort((a, b) => moment(b).localeCompare(moment(a)));
    case 'date-asc':
      return list.sort((a, b) => moment(a).localeCompare(moment(b)));
    case 'amount-desc':
      return list.sort((a, b) => b.amount - a.amount || moment(b).localeCompare(moment(a)));
    case 'amount-asc':
      return list.sort((a, b) => a.amount - b.amount || moment(b).localeCompare(moment(a)));
  }
}

export interface DayGroup {
  date: ISODate;
  total: number;
  items: Expense[];
}

/** Agrupa una lista ya ordenada por fecha conservando su orden. */
export function groupByDate(expenses: readonly Expense[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const e of expenses) {
    const last = groups[groups.length - 1];
    if (last && last.date === e.date) {
      last.items.push(e);
      last.total += e.amount;
    } else {
      groups.push({ date: e.date, total: e.amount, items: [e] });
    }
  }
  return groups;
}

export function isFilterActive(filter: ExpenseFilter): boolean {
  return Boolean(filter.query.trim() || filter.categoryId || filter.accountId || filter.paymentMethodId || filter.range);
}
