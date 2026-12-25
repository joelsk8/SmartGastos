import { useId, useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { addDays } from '../../domain/dates';
import { errorMessage, ValidationError, type FieldErrors } from '../../domain/errors';
import { formatCOP } from '../../domain/money';
import { RECURRING_FREQUENCIES, RECURRING_FREQUENCY_LABELS, recurringStatus } from '../../domain/recurring';
import type { ID, RecurringExpense, RecurringFrequency, RecurringInput } from '../../domain/types';
import { LIMITS } from '../../domain/validation';
import { BigNumber } from '../components/BigNumber';
import { AmountField } from '../components/AmountField';
import { ChipGroup } from '../components/ChipGroup';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { visibleOptions } from '../expense/formModel';
import { RecurringItem } from '../recurring/RecurringItem';

type Editing = RecurringExpense | 'new' | null;

/** Total mensual aproximado de los recurrentes activos (semanal × 52/12, anual / 12). */
function monthlyEquivalent(list: readonly RecurringExpense[]): number {
  const factor: Record<RecurringFrequency, number> = { week: 52 / 12, month: 1, year: 1 / 12 };
  return Math.round(list.reduce((sum, r) => sum + r.amount * factor[r.frequency], 0));
}

export function RecurringScreen() {
  const { data, today } = useApp();
  const [editing, setEditing] = useState<Editing>(null);
  const statuses = data.recurring.map((r) => recurringStatus(r, today));
  const active = statuses.filter((s) => s.recurring.active);
  const inactive = statuses.filter((s) => !s.recurring.active);

  return (
    <div className="screen">
      <ScreenHeader
        title="Gastos recurrentes"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nuevo
          </button>
        }
      />
      <p className="screen-intro">
        Arriendo, servicios, suscripciones o cuotas. Cuando llegue la fecha aparecerán en Inicio para que los registres con un toque;
        nunca se registran solos ni dos veces.
      </p>

      {statuses.length === 0 ? (
        <Card>
          <EmptyState icon="repeat" title="Aún no tienes gastos recurrentes">
            <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
              Crear gasto recurrente
            </button>
          </EmptyState>
        </Card>
      ) : (
        <>
          {active.length > 0 && (
            <section className="hero hero-contrast" aria-label="Compromiso mensual">
              <span className="hero-label">Compromiso mensual</span>
              <BigNumber value={`≈ ${formatCOP(monthlyEquivalent(active.map((s) => s.recurring)))}`} />
              <span className="hero-compare">
                Suma de {active.length} {active.length === 1 ? 'pago activo' : 'pagos activos'}, calculada por mes
              </span>
            </section>
          )}
          {active.length > 0 && (
            <Card title="Activos">
              <ul className="expense-list">
                {active.map((s) => (
                  <RecurringItem key={s.recurring.id} status={s} onEdit={() => setEditing(s.recurring)} />
                ))}
              </ul>
            </Card>
          )}
          {inactive.length > 0 && (
            <Card title="Desactivados">
              <ul className="expense-list recurring-inactive">
                {inactive.map((s) => (
                  <RecurringItem key={s.recurring.id} status={s} onEdit={() => setEditing(s.recurring)} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {editing && (
        <RecurringSheet key={editing === 'new' ? 'new' : editing.id} recurring={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function emptyInput(defaults: { accountId: ID; paymentMethodId: ID; nextDate: string }): RecurringInput {
  return {
    description: '',
    amount: 0,
    categoryId: '',
    subcategoryId: null,
    frequency: 'month',
    active: true,
    ...defaults,
  };
}

function RecurringSheet({ recurring, onClose }: { recurring: RecurringExpense | null; onClose(): void }) {
  const { data, repos, refresh, notify, confirm, today } = useApp();
  const [form, setForm] = useState<RecurringInput>(() => {
    if (recurring) return { ...recurring };
    const account = data.accounts.find((a) => !a.archived && a.id === data.lastUsed.accountId) ?? data.accounts.find((a) => !a.archived);
    const method =
      data.paymentMethods.find((m) => !m.archived && m.id === data.lastUsed.paymentMethodId) ?? data.paymentMethods.find((m) => !m.archived);
    return emptyInput({ accountId: account?.id ?? '', paymentMethodId: method?.id ?? '', nextDate: addDays(today, 1) });
  });
  const [amount, setAmount] = useState<number | null>(recurring?.amount ?? null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const ids = { description: useId(), category: useId(), sub: useId(), account: useId(), method: useId(), date: useId() };

  const set = <K extends keyof RecurringInput>(key: K, value: RecurringInput[K], ...alsoClear: string[]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key && !alsoClear.includes(k))));
  };

  const category = data.categories.find((c) => c.id === form.categoryId);
  const errorProps = (field: string, id: string) => ({
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `${id}-error` : undefined,
  });
  const fieldError = (field: string, id: string) =>
    errors[field] ? (
      <span id={`${id}-error`} className="field-error">
        {errors[field]}
      </span>
    ) : null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const input = { ...form, amount: amount ?? 0 };
    try {
      if (recurring) await repos.recurring.update(recurring.id, input);
      else await repos.recurring.create(input);
      await refresh();
      notify(recurring ? 'Gasto recurrente actualizado' : 'Gasto recurrente creado');
      onClose();
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!recurring) return;
    const ok = await confirm({
      title: 'Eliminar gasto recurrente',
      message: `¿Eliminar “${recurring.description}”? Los gastos que ya registraste se conservan.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await repos.recurring.remove(recurring.id);
      await refresh();
      notify('Gasto recurrente eliminado');
      onClose();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <Sheet
      title={recurring ? 'Editar recurrente' : 'Nuevo recurrente'}
      onClose={onClose}
      footer={
        <>
          {recurring && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar recurrente" onClick={() => void remove()}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="recurring-form" className="button button-primary button-grow" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="recurring-form" className="form" onSubmit={save} noValidate>
        <div className="field">
          <label className="field-label" htmlFor={ids.description}>
            Descripción
          </label>
          <input
            id={ids.description}
            name="description"
            type="text"
            value={form.description}
            maxLength={LIMITS.descriptionMax}
            placeholder="Ej: Arriendo, Netflix, Internet"
            autoComplete="off"
            enterKeyHint="next"
            onChange={(e) => set('description', e.target.value)}
            {...errorProps('description', ids.description)}
          />
          {fieldError('description', ids.description)}
        </div>

        <AmountField
          label="Valor"
          size="normal"
          value={amount}
          onChange={(v) => {
            setAmount(v);
            setErrors(({ amount: _a, ...rest }) => rest);
          }}
          error={errors.amount}
        />

        <ChipGroup
          label="Frecuencia"
          options={RECURRING_FREQUENCIES.map((f) => ({ id: f, label: RECURRING_FREQUENCY_LABELS[f] }))}
          value={form.frequency}
          onChange={(id) => set('frequency', id as RecurringFrequency)}
          error={errors.frequency}
        />

        <div className="field">
          <label className="field-label" htmlFor={ids.date}>
            Próximo pago
          </label>
          <input id={ids.date} name="nextDate" type="date" value={form.nextDate} onChange={(e) => set('nextDate', e.target.value)} {...errorProps('nextDate', ids.date)} />
          {fieldError('nextDate', ids.date)}
        </div>

        <div className="field">
          <label className="field-label" htmlFor={ids.category}>
            Categoría
          </label>
          <select
            id={ids.category}
            name="categoryId"
            value={form.categoryId}
            onChange={(e) => {
              setForm((f) => ({ ...f, categoryId: e.target.value, subcategoryId: null }));
              setErrors(({ categoryId: _c, subcategoryId: _s, ...rest }) => rest);
            }}
            {...errorProps('categoryId', ids.category)}
          >
            <option value="">Selecciona…</option>
            {visibleOptions(data.categories, recurring?.categoryId ?? null).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {fieldError('categoryId', ids.category)}
        </div>

        {category && category.subcategories.length > 0 && (
          <div className="field">
            <label className="field-label" htmlFor={ids.sub}>
              Subcategoría (opcional)
            </label>
            <select id={ids.sub} name="subcategoryId" value={form.subcategoryId ?? ''} onChange={(e) => set('subcategoryId', e.target.value || null)} {...errorProps('subcategoryId', ids.sub)}>
              <option value="">Ninguna</option>
              {visibleOptions(category.subcategories, recurring?.subcategoryId ?? null).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {fieldError('subcategoryId', ids.sub)}
          </div>
        )}

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor={ids.account}>
              Cuenta
            </label>
            <select
              id={ids.account}
              name="accountId"
              value={form.accountId}
              onChange={(e) => {
                const account = data.accounts.find((a) => a.id === e.target.value);
                const method = data.paymentMethods.find((m) => m.id === account?.defaultPaymentMethodId && !m.archived);
                setForm((f) => ({ ...f, accountId: e.target.value, paymentMethodId: method?.id ?? f.paymentMethodId }));
                setErrors(({ accountId: _a, paymentMethodId: _m, ...rest }) => rest);
              }}
              {...errorProps('accountId', ids.account)}
            >
              {visibleOptions(data.accounts, recurring?.accountId ?? null).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {fieldError('accountId', ids.account)}
          </div>
          <div className="field">
            <label className="field-label" htmlFor={ids.method}>
              Método de pago
            </label>
            <select id={ids.method} name="paymentMethodId" value={form.paymentMethodId} onChange={(e) => set('paymentMethodId', e.target.value)} {...errorProps('paymentMethodId', ids.method)}>
              {visibleOptions(data.paymentMethods, recurring?.paymentMethodId ?? null).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {fieldError('paymentMethodId', ids.method)}
          </div>
        </div>

        <label className="switch-field">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
          <span className="switch" aria-hidden="true" />
          <span>
            <strong>Activo</strong>
            <span className="field-hint">Los desactivados no aparecen como pendientes.</span>
          </span>
        </label>
      </form>
    </Sheet>
  );
}
