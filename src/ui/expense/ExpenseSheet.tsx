import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useApp, type ExpenseFormRequest } from '../../app/AppContext';
import { errorMessage, ValidationError, type FieldErrors } from '../../domain/errors';
import { digitsToAmount, formatNumber } from '../../domain/money';
import { quickEntryParser } from '../../domain/quickEntry';
import { LIMITS } from '../../domain/validation';
import { ChipGroup } from '../components/ChipGroup';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { applyQuickEntry, initialFormState, toExpenseInput, visibleOptions, type ExpenseFormState } from './formModel';

export function ExpenseSheet({ request }: { request: ExpenseFormRequest }) {
  const { data, repos, refresh, closeExpenseForm, notify, confirm } = useApp();
  const editing = request.expense;
  const parse = (text: string) => quickEntryParser.parse(text, { ...data, now: new Date() });

  const [form, setForm] = useState<ExpenseFormState>(() => {
    const base = initialFormState(editing, data, data.lastUsed);
    return request.quickText ? applyQuickEntry(base, parse(request.quickText)) : base;
  });
  const [quickText, setQuickText] = useState(request.quickText);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) amountRef.current?.focus();
  }, [editing]);

  const set = <K extends keyof ExpenseFormState>(key: K, value: ExpenseFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
  };

  const category = data.categories.find((c) => c.id === form.categoryId);
  const categoryOptions = useMemo(
    () =>
      visibleOptions(data.categories, form.categoryId).map((c) => ({ id: c.id, label: c.name, icon: c.icon, color: c.color })),
    [data.categories, form.categoryId],
  );
  const subOptions = category
    ? visibleOptions(category.subcategories, form.subcategoryId).map((s) => ({ id: s.id, label: s.name }))
    : [];

  const applyQuick = () => {
    if (!quickText.trim()) return;
    setForm((f) => applyQuickEntry(f, parse(quickText)));
    setErrors({});
  };

  const save = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const input = toExpenseInput(form);
      if (editing) await repos.expenses.update(editing.id, input);
      else await repos.expenses.create(input);
      await repos.settings.setLastUsed({ accountId: input.accountId, paymentMethodId: input.paymentMethodId });
      await refresh();
      closeExpenseForm();
      notify(editing ? 'Gasto actualizado' : 'Gasto guardado');
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await confirm({
      title: 'Eliminar gasto',
      message: `¿Eliminar "${editing.description}"? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await repos.expenses.remove(editing.id);
      await refresh();
      closeExpenseForm();
      notify('Gasto eliminado');
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <Sheet
      title={editing ? 'Editar gasto' : 'Nuevo gasto'}
      onClose={closeExpenseForm}
      footer={
        <>
          {editing && (
            <button type="button" className="button button-danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} /> Eliminar
            </button>
          )}
          <button type="submit" form="expense-form" className="button button-primary button-grow" disabled={saving}>
            <Icon name="check" size={18} /> {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      {!editing && (
        <div className="quick-entry">
          <Icon name="bolt" className="quick-bar-icon" />
          <input
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyQuick();
              }
            }}
            placeholder="Escribe: 18000 almuerzo nequi"
            aria-label="Entrada rápida"
            autoComplete="off"
            enterKeyHint="done"
          />
          <button type="button" className="button button-secondary button-small" onClick={applyQuick}>
            Aplicar
          </button>
        </div>
      )}

      <form id="expense-form" className="form" onSubmit={save} noValidate>
        <label className="field amount-field">
          <span className="field-label">Valor</span>
          <span className="amount-input">
            <span aria-hidden="true">$</span>
            <input
              ref={amountRef}
              name="amount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={form.amount === null ? '' : formatNumber(form.amount)}
              onChange={(e) => set('amount', digitsToAmount(e.target.value))}
              aria-invalid={Boolean(errors.amount)}
            />
          </span>
          {errors.amount && <span className="field-error">{errors.amount}</span>}
        </label>

        <label className="field">
          <span className="field-label">Descripción</span>
          <input
            name="description"
            type="text"
            value={form.description}
            maxLength={LIMITS.descriptionMax}
            placeholder="¿En qué gastaste?"
            onChange={(e) => set('description', e.target.value)}
            aria-invalid={Boolean(errors.description)}
            autoComplete="off"
          />
          {errors.description && <span className="field-error">{errors.description}</span>}
        </label>

        <ChipGroup
          label="Categoría"
          layout="grid"
          options={categoryOptions}
          value={form.categoryId || null}
          onChange={(id) => {
            setForm((f) => ({ ...f, categoryId: id, subcategoryId: f.categoryId === id ? f.subcategoryId : null }));
            setErrors(({ categoryId: _c, subcategoryId: _s, ...rest }) => rest);
          }}
          error={errors.categoryId}
        />

        {subOptions.length > 0 && (
          <ChipGroup
            label="Subcategoría (opcional)"
            layout="scroll"
            options={[{ id: '', label: 'Ninguna' }, ...subOptions]}
            value={form.subcategoryId ?? ''}
            onChange={(id) => set('subcategoryId', id || null)}
            error={errors.subcategoryId}
          />
        )}

        <ChipGroup
          label="Cuenta"
          layout="scroll"
          options={visibleOptions(data.accounts, form.accountId).map((a) => ({ id: a.id, label: a.name, icon: a.icon }))}
          value={form.accountId || null}
          onChange={(id) => set('accountId', id)}
          error={errors.accountId}
        />

        <ChipGroup
          label="Método de pago"
          layout="scroll"
          options={visibleOptions(data.paymentMethods, form.paymentMethodId).map((m) => ({ id: m.id, label: m.name, icon: m.icon }))}
          value={form.paymentMethodId || null}
          onChange={(id) => set('paymentMethodId', id)}
          error={errors.paymentMethodId}
        />

        <div className="field-row">
          <label className="field">
            <span className="field-label">Fecha</span>
            <input name="date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} aria-invalid={Boolean(errors.date)} />
            {errors.date && <span className="field-error">{errors.date}</span>}
          </label>
          <label className="field">
            <span className="field-label">Hora</span>
            <input name="time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} aria-invalid={Boolean(errors.time)} />
            {errors.time && <span className="field-error">{errors.time}</span>}
          </label>
        </div>

        <label className="field">
          <span className="field-label">Nota (opcional)</span>
          <textarea
            name="note"
            rows={2}
            value={form.note}
            maxLength={LIMITS.noteMax}
            onChange={(e) => set('note', e.target.value)}
            aria-invalid={Boolean(errors.note)}
          />
          {errors.note && <span className="field-error">{errors.note}</span>}
        </label>
      </form>
    </Sheet>
  );
}
