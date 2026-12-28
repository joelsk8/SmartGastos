import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { replacePath, ROUTES } from '../../app/router';
import { useFormSave } from '../../app/useFormSave';
import { useLookups } from '../../app/useLookups';
import { formatShortDate, isInRange, resolvePeriod } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { INCOME_TYPE_LABELS, INCOME_TYPES } from '../../domain/moneyRecords';
import type { Income, IncomeInput, IncomeType } from '../../domain/types';
import { LIMITS } from '../../domain/validation';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { AmountField } from '../components/AmountField';
import { BigNumber } from '../components/BigNumber';
import { EmptyState } from '../components/Feedback';
import { SelectField, TextField } from '../components/Fields';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { useAssetAccounts } from '../money/useAssetAccounts';

export function IncomesScreen({ params }: { params: URLSearchParams }) {
  const { data } = useApp();
  const lookups = useLookups();
  const [editing, setEditing] = useState<Income | 'new' | null>(params.has('nuevo') ? 'new' : null);
  const month = data.incomes.filter((i) => isInRange(i.date, resolvePeriod({ preset: 'month' })));

  const close = () => {
    setEditing(null);
    if (params.has('nuevo')) replacePath(ROUTES.incomes);
  };

  return (
    <div className="screen">
      <ScreenHeader
        title="Ingresos"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nuevo
          </button>
        }
      />
      <p className="screen-intro">El dinero que recibes. Suma al saldo de la cuenta donde llega y no cambia tus presupuestos.</p>

      {data.incomes.length === 0 ? (
        <Card>
          <EmptyState icon="arrowDown" title="Aún no tienes ingresos">
            <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
              Registrar ingreso
            </button>
          </EmptyState>
        </Card>
      ) : (
        <>
          <section className="hero hero-contrast" aria-label="Ingresos de este mes">
            <span className="hero-label">Ingresos de este mes</span>
            <BigNumber value={formatCOP(month.reduce((sum, i) => sum + i.amount, 0))} testId="month-income" />
            <span className="hero-compare">
              {month.length} {month.length === 1 ? 'ingreso' : 'ingresos'}
            </span>
          </section>
          <Card title="Historial">
            <ul className="expense-list">
              {data.incomes.map((i) => (
                <li key={i.id}>
                  <button type="button" className="expense-row" onClick={() => setEditing(i)}>
                    <span className="sr-only">Editar </span>
                    <span className="disc" aria-hidden="true">
                      <Icon name="arrowDown" />
                    </span>
                    <span className="expense-main">
                      <span className="expense-desc">{i.description}</span>
                      <span className="expense-detail">
                        {[i.type && INCOME_TYPE_LABELS[i.type], lookups.account(i.accountId)?.name].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="expense-side">
                      <span className="expense-amount">{formatCOP(i.amount)}</span>
                      <span className="expense-time">{formatShortDate(i.date)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      {editing && <IncomeSheet key={editing === 'new' ? 'new' : editing.id} income={editing === 'new' ? null : editing} onClose={close} />}
    </div>
  );
}

function IncomeSheet({ income, onClose }: { income: Income | null; onClose(): void }) {
  const { repos, today, confirm } = useApp();
  const accounts = useAssetAccounts(income?.accountId);
  const { run } = useCatalogActions();
  const { errors, clearError, saving, save } = useFormSave(onClose);
  const [amount, setAmount] = useState<number | null>(income?.amount ?? null);
  const [form, setForm] = useState<Omit<IncomeInput, 'amount'>>(() => ({
    description: income?.description ?? '',
    date: income?.date ?? today,
    accountId: income?.accountId ?? accounts.defaultId,
    type: income?.type ?? null,
  }));
  const set = (patch: Partial<IncomeInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    Object.keys(patch).forEach(clearError);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = { ...form, amount: amount ?? 0 };
    void save(() => (income ? repos.incomes.update(income.id, input) : repos.incomes.create(input)), income ? 'Ingreso actualizado' : 'Ingreso guardado');
  };

  const remove = async () => {
    if (!income) return;
    const ok = await confirm({
      title: 'Eliminar ingreso',
      message: `¿Eliminar “${income.description}”? El saldo de la cuenta bajará ${formatCOP(income.amount)}.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok && (await run(() => repos.incomes.remove(income.id), 'Ingreso eliminado'))) onClose();
  };

  return (
    <Sheet
      title={income ? 'Editar ingreso' : 'Nuevo ingreso'}
      onClose={onClose}
      footer={
        <>
          {income && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar ingreso" onClick={() => void remove()}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="income-form" className="button button-primary button-grow" disabled={saving}>
            Guardar
          </button>
        </>
      }
    >
      <form id="income-form" className="form" onSubmit={submit} noValidate>
        <AmountField label="Valor" value={amount} onChange={(v) => { setAmount(v); clearError('amount'); }} error={errors.amount} />
        <TextField label="Descripción" name="description" value={form.description} maxLength={LIMITS.descriptionMax} placeholder="Ej: Sueldo de diciembre" onChange={(description) => set({ description })} error={errors.description} />
        <SelectField label="Cuenta de destino" name="accountId" value={form.accountId} options={accounts.options} onChange={(accountId) => set({ accountId })} error={errors.accountId} />
        <div className="field-row">
          <TextField label="Fecha" name="date" type="date" value={form.date} onChange={(date) => set({ date })} error={errors.date} />
          <SelectField
            label="Tipo (opcional)"
            name="type"
            value={form.type ?? ''}
            empty="Sin tipo"
            options={INCOME_TYPES.map((t) => ({ id: t, label: INCOME_TYPE_LABELS[t] }))}
            onChange={(type) => set({ type: (type || null) as IncomeType | null })}
            error={errors.type}
          />
        </div>
      </form>
    </Sheet>
  );
}
