import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { useExpenseActions } from '../../app/useExpenseActions';
import { currentTime, todayISO } from '../../domain/dates';
import { errorMessage } from '../../domain/errors';
import { isCompleteQuickEntry, quickEntryParser } from '../../domain/quickEntry';
import { Icon } from './Icon';

/**
 * Registro rápido en Inicio. Si el texto trae todo lo necesario (valor,
 * categoría, cuenta y método sin dudas) se guarda directamente con opción de
 * deshacer; si falta algo o hay ambigüedad, abre el formulario precargado.
 */
export function QuickEntryBar() {
  const { data, openExpenseForm, notify } = useApp();
  const { saveExpense } = useExpenseActions();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const result = useMemo(() => (text.trim() ? quickEntryParser.parse(text, { ...data, now: new Date() }) : null), [text, data]);
  const complete = result ? isCompleteQuickEntry(result) : false;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!result || !complete) {
      openExpenseForm(null, text.trim());
      setText('');
      return;
    }
    setBusy(true);
    try {
      const now = new Date();
      await saveExpense(
        {
          amount: result.amount ?? 0,
          description: result.description ?? '',
          date: result.date ?? todayISO(now),
          time: result.time ?? currentTime(now),
          categoryId: result.categoryId ?? '',
          subcategoryId: result.subcategoryId ?? null,
          accountId: result.accountId ?? '',
          paymentMethodId: result.paymentMethodId ?? '',
          note: '',
        },
        null,
        { undo: true },
      );
      setText('');
    } catch (error) {
      // Si algo no valida, se continúa en el formulario con el texto.
      notify(errorMessage(error), 'error');
      openExpenseForm(null, text.trim());
      setText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="quick-bar-wrap" onSubmit={submit}>
      <div className="quick-bar">
        <Icon name="bolt" className="quick-bar-icon" />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ej: 18000 almuerzo nequi"
          aria-label="Registro rápido"
          enterKeyHint="go"
          autoComplete="off"
        />
      </div>
      <div className="quick-foot">
        <p className={`quick-hint${complete ? ' ready' : ''}`} data-testid="quick-hint">
          {!result
            ? 'Escribe el valor, qué fue y con qué pagaste.'
            : complete
            ? `Se guardará: ${result.matches.filter((m) => m.field !== 'date').map((m) => m.label).join(' · ')}`
            : result.ambiguities.length
              ? 'Hay datos por confirmar: se abrirá el formulario.'
              : 'Completarás los datos que falten en el formulario.'}
        </p>
        <button type="submit" className="button" disabled={busy}>
          {complete ? 'Guardar' : 'Registrar'}
        </button>
      </div>
    </form>
  );
}
