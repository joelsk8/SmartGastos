import { useLookups } from '../../app/useLookups';
import { BUDGET_PERIOD_LABELS, type BudgetStatus } from '../../domain/budgets';
import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { BigNumber } from '../components/BigNumber';
import { ProgressBar } from '../components/Charts';
import { Icon } from '../components/Icon';
import { IconDisc } from '../components/IconDisc';
import { budgetName } from './budgetText';

const LEVEL_TEXT = { ok: 'En control', warning: 'Cerca del límite', over: 'Superado' } as const;

/**
 * Estado de un presupuesto. Lo primero que se lee es cuánto queda; el color del
 * bloque (o del medidor, si es `compact`) indica el nivel, siempre acompañado de texto.
 */
export function BudgetCard({ status, compact = false, onClick }: { status: BudgetStatus; compact?: boolean; onClick?: () => void }) {
  const lookups = useLookups();
  const { icon, name } = budgetName(status, lookups.category);
  const pct = Math.round(status.ratio * 100);
  const projectedOver = status.level !== 'over' && status.projected > status.budget.amount;
  const daysText = status.daysLeft === 0 ? 'Último día' : status.daysLeft === 1 ? 'Queda 1 día' : `Quedan ${status.daysLeft} días`;

  const body = (
    <>
      <span className="budget-head">
        <IconDisc icon={icon} />
        <span className="budget-title">
          <span className="budget-name">{name}</span>
          <span className="budget-period">{BUDGET_PERIOD_LABELS[status.budget.period]}</span>
        </span>
        <span className="budget-badge">{LEVEL_TEXT[status.level]}</span>
      </span>
      <span className="budget-main">
        <span className="budget-left">
          <span className="budget-label">{status.remaining >= 0 ? 'Te quedan' : 'Te excediste en'}</span>
          <BigNumber value={formatCOP(Math.abs(status.remaining))} />
        </span>
        <span className="budget-pct">{pct}%</span>
      </span>
      <ProgressBar ratio={status.ratio} level={status.level} label={`${name}: ${pct}% usado`} />
      {compact ? (
        <span className="budget-label budget-line">
          <span>
            {formatCOP(status.spent)} de {formatCOP(status.budget.amount)}
          </span>
          <span>{daysText}</span>
          {!projectedOver && status.level !== 'over' && <span>Proyección al cierre: {formatCOP(status.projected)}</span>}
        </span>
      ) : (
        <span className="budget-facts">
          <span>
            <span className="budget-label">Gastado</span>
            <strong>
              {formatCOP(status.spent)} de {formatCOP(status.budget.amount)}
            </strong>
          </span>
          <span>
            <span className="budget-label">Hasta el {formatShortDate(status.range.end)}</span>
            <strong>{daysText}</strong>
          </span>
          <span>
            <span className="budget-label">Proyección</span>
            <strong>{formatCOP(status.projected)}</strong>
          </span>
        </span>
      )}
      {projectedOver && (
        <span className="budget-projection">
          <Icon name="alert" size={18} /> A este ritmo cerrarás en {formatCOP(status.projected)}
        </span>
      )}
    </>
  );

  const className = `budget-card level-${status.level}${compact ? ' compact' : ''}`;
  return onClick ? (
    <button type="button" className={className} onClick={onClick}>
      <span className="sr-only">Editar presupuesto </span>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}
