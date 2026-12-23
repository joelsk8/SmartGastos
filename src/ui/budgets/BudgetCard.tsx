import { useLookups } from '../../app/useLookups';
import { BUDGET_PERIOD_LABELS, type BudgetStatus } from '../../domain/budgets';
import { formatRange } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { ProgressBar } from '../components/Charts';
import { budgetName } from './budgetText';

const LEVEL_TEXT = { ok: 'En control', warning: 'Cerca del límite', over: 'Superado' } as const;

/** Estado de un presupuesto: gastado vs límite, porcentaje, saldo y proyección. */
export function BudgetCard({ status, compact = false, onClick }: { status: BudgetStatus; compact?: boolean; onClick?: () => void }) {
  const lookups = useLookups();
  const { icon, name } = budgetName(status, lookups.category);
  const pct = Math.round(status.ratio * 100);
  const projectedOver = status.level !== 'over' && status.projected > status.budget.amount;

  const body = (
    <>
      <div className="budget-head">
        <span className="budget-name">
          <span aria-hidden="true">{icon}</span> {name}
          <span className="budget-period">{BUDGET_PERIOD_LABELS[status.budget.period]}</span>
        </span>
        <span className={`budget-pct level-${status.level}`}>{pct}%</span>
      </div>
      <ProgressBar ratio={status.ratio} level={status.level} label={`${name}: ${pct}% usado`} />
      <div className="budget-meta">
        <span>
          {formatCOP(status.spent)} de {formatCOP(status.budget.amount)}
        </span>
        <span className={`level-${status.level}`}>
          {status.remaining >= 0 ? `Quedan ${formatCOP(status.remaining)}` : `Excedido ${formatCOP(-status.remaining)}`}
        </span>
      </div>
      {!compact && (
        <div className="budget-foot">
          <span className={`budget-badge level-${status.level}`}>{LEVEL_TEXT[status.level]}</span>
          <span>
            {formatRange(status.range)} · {status.daysLeft === 0 ? 'último día' : `${status.daysLeft} días restantes`}
          </span>
        </div>
      )}
      {projectedOver && (
        <p className="budget-projection">⚠️ A este ritmo cerrarás en {formatCOP(status.projected)}</p>
      )}
    </>
  );

  return onClick ? (
    <button type="button" className={`budget-card level-border-${status.level}`} onClick={onClick} aria-label={`Editar presupuesto ${name}`}>
      {body}
    </button>
  ) : (
    <div className={`budget-card level-border-${status.level}`}>{body}</div>
  );
}
