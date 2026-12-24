import { useLookups } from '../../app/useLookups';
import { useRecurringActions } from '../../app/useRecurringActions';
import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { RECURRING_FREQUENCY_LABELS, recurringDueText, type RecurringStatus } from '../../domain/recurring';
import { EntityIcon } from '../components/EntityIcon';

/** Fila de un recurrente: nombre, valor, fecha y, si ya venció, acciones para registrarlo u omitirlo. */
export function RecurringItem({ status, onEdit }: { status: RecurringStatus; onEdit?: () => void }) {
  const lookups = useLookups();
  const { register, skip } = useRecurringActions();
  const { recurring, state, pendingCount } = status;
  const category = lookups.category(recurring.categoryId);
  const actionable = state === 'overdue' || state === 'due';

  const main = (
    <>
      <span className="expense-icon" style={{ background: `${category.color}22`, ['--icon-color' as string]: category.color }} aria-hidden="true">
        <EntityIcon icon={category.icon} className="entity-icon" />
      </span>
      <span className="expense-main">
        <span className="expense-desc">
          {onEdit && <span className="sr-only">Editar </span>}
          {recurring.description}
        </span>
        <span className={`expense-detail recurring-due state-${state}`}>
          {recurringDueText(status)}
          {pendingCount > 1 && ` · ${pendingCount} pendientes`}
        </span>
      </span>
      <span className="expense-side">
        <span className="expense-amount">{formatCOP(recurring.amount)}</span>
        <span className="expense-time">
          {RECURRING_FREQUENCY_LABELS[recurring.frequency]} · {formatShortDate(recurring.nextDate)}
        </span>
      </span>
    </>
  );

  return (
    <li className="recurring-item">
      {onEdit ? (
        <button type="button" className="expense-row" onClick={onEdit}>
          {main}
        </button>
      ) : (
        <div className="expense-row">{main}</div>
      )}
      {actionable && (
        <div className="recurring-actions">
          <button type="button" className="button button-secondary button-small" onClick={() => void skip(recurring)}>
            Omitir<span className="sr-only"> {recurring.description}</span>
          </button>
          <button type="button" className="button button-primary button-small" onClick={() => void register(recurring)}>
            Registrar<span className="sr-only"> {recurring.description}</span>
          </button>
        </div>
      )}
    </li>
  );
}
