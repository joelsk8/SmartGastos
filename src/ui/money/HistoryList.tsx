import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { Icon } from '../components/Icon';

export interface HistoryItem {
  id: string;
  label: string;
  date: string;
  amount: number;
  /** Si existe, muestra el botón para eliminar el registro. */
  onRemove?: () => void;
}

/** Historial de pagos o cobros dentro de una hoja. */
export function HistoryList({ title, items, empty }: { title: string; items: HistoryItem[]; empty: string }) {
  return (
    <section>
      <h3 className="section-title">{title}</h3>
      {items.length === 0 ? (
        <p className="card-note">{empty}</p>
      ) : (
        <ul className="frequent" aria-label={title}>
          {items.map((i) => (
            <li key={i.id}>
              <span className="expense-main">
                <span className="frequent-name">{i.label}</span>
                <span className="frequent-meta">{formatShortDate(i.date)}</span>
              </span>
              <span className="expense-amount">{formatCOP(i.amount)}</span>
              {i.onRemove && (
                <button type="button" className="icon-button small danger" aria-label={`Eliminar ${i.label} de ${formatCOP(i.amount)}`} onClick={i.onRemove}>
                  <Icon name="trash" size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
