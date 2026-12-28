import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useApp, type ExpenseFormRequest } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { useExpenseActions } from '../../app/useExpenseActions';
import { errorMessage, ValidationError, type FieldErrors } from '../../domain/errors';
import { quickEntryParser, type QuickEntryField } from '../../domain/quickEntry';
import { LIMITS } from '../../domain/validation';
import { normalizeTerm, suggestVocabulary } from '../../domain/vocabulary';
import { AmountField } from '../components/AmountField';
import { ChipGroup } from '../components/ChipGroup';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { applyQuickEntry, initialFormState, selectAccount, toExpenseInput, visibleOptions, type ExpenseFormState } from './formModel';
import { QuickEntryPreview } from './QuickEntryPreview';

/** Subcategoría inicial "Deudas › Tarjeta de crédito". */
const CARD_PAYMENT_SUBCATEGORY = 'cat-deudas--tarjeta-de-credito';

export function ExpenseSheet({ request }: { request: ExpenseFormRequest }) {
  const { data, closeExpenseForm, openExpenseForm, notify } = useApp();
  const { saveExpense, deleteExpense } = useExpenseActions();
  const editing = request.expense;
  const recurringSource = editing?.recurringId ? data.recurring.find((r) => r.id === editing.recurringId) : undefined;
  const parse = (text: string) => quickEntryParser.parse(text, { ...data, now: new Date() });

  const freshState = () => initialFormState(null, data, data.lastUsed);
  const [form, setForm] = useState<ExpenseFormState>(() => {
    const base = initialFormState(editing, data, data.lastUsed, new Date(), request.template);
    return request.quickText ? applyQuickEntry(base, parse(request.quickText)) : base;
  });
  const [quickText, setQuickText] = useState(request.quickText);
  const [resolved, setResolved] = useState<Set<QuickEntryField>>(new Set());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const errorIds = { description: useId(), date: useId(), time: useId(), note: useId() };
  const preview = useMemo(() => (quickText.trim() ? parse(quickText) : null), [quickText, data]);

  useEffect(() => {
    if (!editing && !request.quickText) amountRef.current?.focus();
  }, [editing, request.quickText]);

  const set = <K extends keyof ExpenseFormState>(key: K, value: ExpenseFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
  };

  const category = data.categories.find((c) => c.id === form.categoryId);
  const categoryOptions = useMemo(
    () => visibleOptions(data.categories, form.categoryId).map((c) => ({ id: c.id, label: c.name, icon: c.icon, color: c.color })),
    [data.categories, form.categoryId],
  );
  const subOptions = category
    ? visibleOptions(category.subcategories, form.subcategoryId).map((s) => ({ id: s.id, label: s.name }))
    : [];

  const applyQuick = () => {
    if (!preview) return;
    setForm((f) => applyQuickEntry(f, preview));
    setResolved(new Set());
    setErrors({});
  };

  const submit = async (event: FormEvent | null, another: boolean) => {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      // Si el registro rápido no acertó la categoría y el usuario la corrigió, se ofrece recordarlo.
      const learn =
        !editing && preview && normalizeTerm(form.description) === normalizeTerm(preview.description ?? '')
          ? suggestVocabulary(preview, { categoryId: form.categoryId, subcategoryId: form.subcategoryId }, data, data.vocabulary)
          : null;
      await saveExpense(toExpenseInput(form), editing, { learn });
      if (another) {
        setForm(freshState());
        setQuickText('');
        setResolved(new Set());
        setErrors({});
        amountRef.current?.focus();
      } else {
        closeExpenseForm();
      }
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (editing && (await deleteExpense(editing))) closeExpenseForm();
  };

  return (
    <Sheet
      title={editing ? 'Editar gasto' : 'Nuevo gasto'}
      onClose={closeExpenseForm}
      footer={
        editing ? (
          <>
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar" onClick={remove}>
              <Icon name="trash" />
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => openExpenseForm(null, '', editing)}
              title="Registrar otro gasto igual con la fecha de hoy"
            >
              <Icon name="copy" size={18} /> Duplicar
            </button>
            <button type="submit" form="expense-form" className="button button-primary button-grow" disabled={saving}>
              <Icon name="check" size={18} /> {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="button button-secondary" disabled={saving} onClick={() => void submit(null, true)}>
              Guardar y otro
            </button>
            <button type="submit" form="expense-form" className="button button-primary button-grow" disabled={saving}>
              <Icon name="check" size={18} /> {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        )
      }
    >
      {!editing && (
        <div className="quick-block">
          <div className="quick-entry">
            <Icon name="bolt" className="quick-bar-icon" />
            <input
              type="text"
              value={quickText}
              onChange={(e) => {
                setQuickText(e.target.value);
                setResolved(new Set());
              }}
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
            <button type="button" className="button button-secondary button-small" onClick={applyQuick} disabled={!preview}>
              Aplicar
            </button>
          </div>
          {preview && (
            <QuickEntryPreview
              result={preview}
              resolved={resolved}
              onChoose={(field, option) => {
                setForm((f) => applyQuickEntry(f, option.patch));
                setResolved((r) => new Set(r).add(field));
              }}
            />
          )}
        </div>
      )}

      {editing?.recurringId && (
        <p className="origin-note" data-testid="recurring-origin">
          <Icon name="repeat" size={16} />
          <span>
            Generado desde el gasto recurrente{recurringSource ? ` “${recurringSource.description}”` : ' (ya eliminado)'}.
          </span>
        </p>
      )}

      <form id="expense-form" className="form" onSubmit={(e) => void submit(e, false)} noValidate>
        <AmountField ref={amountRef} label="Valor" value={form.amount} onChange={(v) => set('amount', v)} error={errors.amount} />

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
            aria-describedby={errors.description ? errorIds.description : undefined}
            autoComplete="off"
            enterKeyHint="next"
          />
          {errors.description && (
            <span id={errorIds.description} className="field-error">
              {errors.description}
            </span>
          )}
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

        {form.subcategoryId === CARD_PAYMENT_SUBCATEGORY && (
          <p className="field-hint">
            ¿Es el pago de una tarjeta que ya usas aquí? Regístralo en{' '}
            <a className="link" href={`#${ROUTES.cards}`} onClick={closeExpenseForm}>
              Tarjetas y deudas
            </a>{' '}
            para no contar dos veces lo que compraste con ella.
          </p>
        )}

        <ChipGroup
          label="Cuenta"
          layout="scroll"
          options={visibleOptions(data.accounts, form.accountId).map((a) => ({ id: a.id, label: a.name, icon: a.icon }))}
          value={form.accountId || null}
          onChange={(id) => {
            setForm((f) => selectAccount(f, id, data));
            setErrors(({ accountId: _a, paymentMethodId: _m, ...rest }) => rest);
          }}
          error={errors.accountId}
        />

        {data.accounts.find((a) => a.id === form.accountId)?.kind === 'credit' && (
          <p className="field-hint" data-testid="credit-hint">
            Aumentará la deuda de esta tarjeta. Tu dinero disponible no cambia hasta que la pagues.
          </p>
        )}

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
            <input name="date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} aria-invalid={Boolean(errors.date)} aria-describedby={errors.date ? errorIds.date : undefined} />
            {errors.date && <span id={errorIds.date} className="field-error">{errors.date}</span>}
          </label>
          <label className="field">
            <span className="field-label">Hora</span>
            <input name="time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} aria-invalid={Boolean(errors.time)} aria-describedby={errors.time ? errorIds.time : undefined} />
            {errors.time && <span id={errorIds.time} className="field-error">{errors.time}</span>}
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
            aria-describedby={errors.note ? errorIds.note : undefined}
          />
          {errors.note && <span id={errorIds.note} className="field-error">{errors.note}</span>}
        </label>
      </form>
    </Sheet>
  );
}
