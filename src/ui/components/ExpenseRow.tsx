import { useApp } from '../../app/AppContext';
import { useLookups } from '../../app/useLookups';
import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import type { Expense } from '../../domain/types';

export function ExpenseRow({ expense, showDate = false }: { expense: Expense; showDate?: boolean }) {
  const { openExpenseForm } = useApp();
  const lookups = useLookups();
  const category = lookups.category(expense.categoryId);
  const sub = lookups.subcategoryName(expense);
  const account = lookups.account(expense.accountId);
  const detail = [sub ?? category.name, account?.name].filter(Boolean).join(' · ');

  return (
    <li>
      <button type="button" className="expense-row" onClick={() => openExpenseForm(expense)} aria-label={`Editar ${expense.description}`}>
        <span className="expense-icon" style={{ background: `${category.color}22`, color: category.color }} aria-hidden="true">
          {category.icon}
        </span>
        <span className="expense-main">
          <span className="expense-desc">{expense.description}</span>
          <span className="expense-detail">{detail}</span>
        </span>
        <span className="expense-side">
          <span className="expense-amount">{formatCOP(expense.amount)}</span>
          <span className="expense-time">{showDate ? `${formatShortDate(expense.date)} · ${expense.time}` : expense.time}</span>
        </span>
      </button>
    </li>
  );
}
