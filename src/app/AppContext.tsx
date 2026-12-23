import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Repositories } from '../data';
import type { LastUsed } from '../data/settingsRepository';
import { resolvePeriod, todayISO, type Period } from '../domain/dates';
import type { Catalogs, DateRange, Expense, ISODate } from '../domain/types';

export interface AppData extends Catalogs {
  expenses: Expense[];
  lastUsed: LastUsed;
}

export async function loadAppData(repos: Repositories): Promise<AppData> {
  const [expenses, categories, accounts, paymentMethods, lastUsed] = await Promise.all([
    repos.expenses.list(),
    repos.categories.list(),
    repos.accounts.list(),
    repos.paymentMethods.list(),
    repos.settings.getLastUsed(),
  ]);
  return { expenses, categories, accounts, paymentMethods, lastUsed };
}

export interface ExpenseFormRequest {
  expense: Expense | null;
  quickText: string;
  /** Cambia en cada apertura para reiniciar el formulario. */
  key: number;
}

export type ToastTone = 'success' | 'error';

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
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
  openExpenseForm(expense?: Expense | null, quickText?: string): void;
  closeExpenseForm(): void;
  toasts: ToastMessage[];
  notify(message: string, tone?: ToastTone): void;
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

  const openExpenseForm = useCallback((expense: Expense | null = null, quickText = '') => {
    counter.current += 1;
    setExpenseForm({ expense, quickText, key: counter.current });
  }, []);
  const closeExpenseForm = useCallback(() => setExpenseForm(null), []);

  const notify = useCallback((message: string, tone: ToastTone = 'success') => {
    counter.current += 1;
    const id = counter.current;
    setToasts((list) => [...list.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 5000 : 2600);
  }, []);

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
      confirmRequest,
      confirm,
    }),
    [repos, data, refresh, period, range, today, expenseForm, openExpenseForm, closeExpenseForm, toasts, notify, confirmRequest, confirm],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
