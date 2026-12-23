import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { useLookups } from '../../app/useLookups';
import { BUDGET_PERIOD_LABELS, BUDGET_PERIODS, computeBudgetStatus } from '../../domain/budgets';
import { errorMessage, ValidationError, type FieldErrors } from '../../domain/errors';
import type { Budget, BudgetPeriod } from '../../domain/types';
import { BudgetCard } from '../budgets/BudgetCard';
import { AmountField } from '../components/AmountField';
import { ChipGroup } from '../components/ChipGroup';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';

type Editing = Budget | 'new' | null;

export function BudgetsScreen() {
  const { data, today } = useApp();
  const [editing, setEditing] = useState<Editing>(null);
  const statuses = data.budgets.map((b) => computeBudgetStatus(b, data.expenses, today));
  const active = statuses.filter((s) => s.budget.active);
  const inactive = statuses.filter((s) => !s.budget.active);

  return (
    <div className="screen">
      <ScreenHeader
        title="Presupuestos"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nuevo
          </button>
        }
      />
      <p className="screen-intro">
        Define cuánto quieres gastar por semana, mes o año, en total o por categoría. Te avisaremos al llegar al 80 % y al superar el límite.
      </p>

      {statuses.length === 0 ? (
        <Card>
          <EmptyState icon="🎯" title="Aún no tienes presupuestos">
            <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
              Crear presupuesto
            </button>
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="budget-list">
            {active.map((s) => (
              <BudgetCard key={s.budget.id} status={s} onClick={() => setEditing(s.budget)} />
            ))}
          </div>
          {inactive.length > 0 && (
            <section className="budget-inactive">
              <h2 className="section-title">Desactivados</h2>
              <div className="budget-list">
                {inactive.map((s) => (
                  <BudgetCard key={s.budget.id} status={s} compact onClick={() => setEditing(s.budget)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {editing && <BudgetSheet key={editing === 'new' ? 'new' : editing.id} budget={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function BudgetSheet({ budget, onClose }: { budget: Budget | null; onClose(): void }) {
  const { data, repos, refresh, notify, confirm } = useApp();
  const lookups = useLookups();
  const [categoryId, setCategoryId] = useState<string>(budget?.categoryId ?? '');
  const [period, setPeriod] = useState<BudgetPeriod>(budget?.period ?? 'month');
  const [amount, setAmount] = useState<number | null>(budget?.amount ?? null);
  const [active, setActive] = useState(budget?.active ?? true);
  const [errors, setErrors] = useState<FieldErrors>({});

  const categories = data.categories.filter((c) => !c.archived || c.id === budget?.categoryId);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const input = { categoryId: categoryId || null, period, amount: amount ?? 0, active };
    try {
      if (budget) await repos.budgets.update(budget.id, input);
      else await repos.budgets.create(input);
      await refresh();
      notify(budget ? 'Presupuesto actualizado' : 'Presupuesto creado');
      onClose();
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    }
  };

  const remove = async () => {
    if (!budget) return;
    const name = budget.categoryId ? lookups.category(budget.categoryId).name : 'Total general';
    const ok = await confirm({
      title: 'Eliminar presupuesto',
      message: `¿Eliminar el presupuesto ${BUDGET_PERIOD_LABELS[budget.period].toLowerCase()} de ${name}? Tus gastos no se modifican.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await repos.budgets.remove(budget.id);
      await refresh();
      notify('Presupuesto eliminado');
      onClose();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <Sheet
      title={budget ? 'Editar presupuesto' : 'Nuevo presupuesto'}
      onClose={onClose}
      footer={
        <>
          {budget && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar presupuesto" onClick={remove}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="budget-form" className="button button-primary button-grow">
            Guardar
          </button>
        </>
      }
    >
      <form id="budget-form" className="form" onSubmit={save} noValidate>
        <AmountField label="Límite" value={amount} onChange={(v) => {
          setAmount(v);
          setErrors(({ amount: _a, ...rest }) => rest);
        }} error={errors.amount} />

        <label className="field">
          <span className="field-label">Aplica a</span>
          <select
            name="categoryId"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setErrors(({ categoryId: _c, ...rest }) => rest);
            }}
            aria-invalid={Boolean(errors.categoryId)}
          >
            <option value="">💰 Total general (todas las categorías)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
          {errors.categoryId && <span className="field-error">{errors.categoryId}</span>}
        </label>

        <ChipGroup
          label="Período"
          options={BUDGET_PERIODS.map((p) => ({ id: p, label: BUDGET_PERIOD_LABELS[p] }))}
          value={period}
          onChange={(id) => {
            setPeriod(id as BudgetPeriod);
            setErrors(({ categoryId: _c, ...rest }) => rest);
          }}
          error={errors.period}
        />

        <label className="switch-field">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span className="switch" aria-hidden="true" />
          <span>
            <strong>Activo</strong>
            <span className="field-hint">Los presupuestos desactivados no generan alertas.</span>
          </span>
        </label>
      </form>
    </Sheet>
  );
}
