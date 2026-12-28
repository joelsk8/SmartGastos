import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Repositories } from '../data';
import type { LastUsed } from '../data/settingsRepository';
import { resolvePeriod, todayISO, type Period } from '../domain/dates';
import type { Budget, Catalogs, DateRange, Expense, ISODate, MoneyRecords, RecurringExpense, VocabularyTerm } from '../domain/types';

export interface AppData extends Catalogs, MoneyRecords {
  budgets: Budget[];
  vocabulary: VocabularyTerm[];
  recurring: RecurringExpense[];
  lastUsed: LastUsed;
}

export async function loadAppData(repos: Repositories): Promise<AppData> {
  const [expenses, categories, accounts, paymentMethods, budgets, vocabulary, recurring, lastUsed, incomes, cardPayments, receivables, collections, transfers] = await Promise.all([
    repos.expenses.list(),
    repos.categories.list(),
    repos.accounts.list(),
    repos.paymentMethods.list(),
    repos.budgets.list(),
    repos.vocabulary.list(),
    repos.recurring.list(),
    repos.settings.getLastUsed(),
    repos.incomes.list(),
    repos.cardPayments.list(),
    repos.receivables.list(),
    repos.receivables.listCollections(),
    repos.transfers.list(),
  ]);
  return { expenses, categories, accounts, paymentMethods, budgets, vocabulary, recurring, lastUsed, incomes, cardPayments, receivables, collections, transfers };
}

export interface ExpenseFormRequest {
  expense: Expense | null;
  quickText: string;
  /** Gasto a duplicar: precarga sus datos en un gasto nuevo con fecha y hora actuales. */
  template: Expense | null;
  /** Cambia en cada apertura para reiniciar el formulario. */
  key: number;
}

export type ToastTone = 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  run(): void | Promise<void>;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve(value: boolean): void;
}

interface AppContextValue {
  repos: Repositories;
  data: AppData;
  refresh(): Promise<void>;
  period: Period;
  setPeriod(period: Period): void;
  range: DateRange;
  today: ISODate;
  expenseForm: ExpenseFormRequest | null;
  openExpenseForm(expense?: Expense | null, quickText?: string, template?: Expense | null): void;
  closeExpenseForm(): void;
  toasts: ToastMessage[];
  notify(message: string, tone?: ToastTone, action?: ToastAction): void;
  dismissToast(id: number): void;
  confirmRequest: ConfirmRequest | null;
  confirm(options: ConfirmOptions): Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ repos, initialData, children }: { repos: Repositories; initialData: AppData; children: ReactNode }) {
  const [data, setData] = useState(initialData);
  const [period, setPeriod] = useState<Period>({ preset: 'month' });
  const [expenseForm, setExpenseForm] = useState<ExpenseFormRequest | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const counter = useRef(0);

  const refresh = useCallback(async () => setData(await loadAppData(repos)), [repos]);

  const openExpenseForm = useCallback((expense: Expense | null = null, quickText = '', template: Expense | null = null) => {
    counter.current += 1;
    setExpenseForm({ expense, quickText, template, key: counter.current });
  }, []);
  const closeExpenseForm = useCallback(() => setExpenseForm(null), []);

  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success', action?: ToastAction) => {
      counter.current += 1;
      const id = counter.current;
      setToasts((list) => [...list.slice(-2), { id, message, tone, action }]);
      const duration = action ? 6000 : tone === 'success' ? 2600 : 5000;
      window.setTimeout(() => dismissToast(id), duration);
    },
    [dismissToast],
  );

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setConfirmRequest({
          ...options,
          resolve: (value) => {
            setConfirmRequest(null);
            resolve(value);
          },
        });
      }),
    [],
  );

  const today = todayISO();
  const range = useMemo(() => resolvePeriod(period), [period, today]);

  const value = useMemo<AppContextValue>(
    () => ({
      repos,
      data,
      refresh,
      period,
      setPeriod,
      range,
      today,
      expenseForm,
      openExpenseForm,
      closeExpenseForm,
      toasts,
      notify,
      dismissToast,
      confirmRequest,
      confirm,
    }),
    [repos, data, refresh, period, range, today, expenseForm, openExpenseForm, closeExpenseForm, toasts, notify, dismissToast, confirmRequest, confirm],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
