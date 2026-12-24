import { useApp } from '../../app/AppContext';
import { buildPath, ROUTES } from '../../app/router';
import { useBreakdownRows, useBudgetStatuses, usePeriodAnalysis } from '../../app/useAnalysis';
import { useLookups } from '../../app/useLookups';
import { formatRange, formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { pendingRecurring } from '../../domain/recurring';
import { RecurringItem } from '../recurring/RecurringItem';
import { BudgetCard } from '../budgets/BudgetCard';
import { BreakdownList, DeltaBadge, EvolutionChart } from '../components/Charts';
import { ExpenseRow } from '../components/ExpenseRow';
import { EntityIcon } from '../components/EntityIcon';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { PeriodSelector } from '../components/PeriodSelector';
import { QuickEntryBar } from '../components/QuickEntryBar';
import { Card } from '../components/ScreenHeader';

const RECENT_COUNT = 5;
const TOP_CATEGORIES = 5;
const HOME_BUDGETS = 3;

export function HomeScreen() {
  const { data, range, today, openExpenseForm } = useApp();
  const lookups = useLookups();
  const rows = useBreakdownRows();
  const { stats, comparison } = usePeriodAnalysis();
  const budgets = useBudgetStatuses();
  const recent = data.expenses.slice(0, RECENT_COUNT);
  const top = stats.topCategory ? lookups.category(stats.topCategory.id) : null;
  const hasAnyExpense = data.expenses.length > 0;

  if (!hasAnyExpense) {
    return (
      <div className="screen">
        <HomeHeader />
        <QuickEntryBar />
        <Card>
          <EmptyState icon="hand" title="¡Bienvenido a SmartGastos!">
            <p>Registra tu primer gasto con el botón + o escribiendo arriba algo como “18000 almuerzo nequi”.</p>
            <button type="button" className="button button-primary" onClick={() => openExpenseForm()}>
              <Icon name="plus" size={18} /> Registrar gasto
            </button>
          </EmptyState>
        </Card>
        <PendingRecurringCard />
        <BudgetTeaser hasBudgets={data.budgets.length > 0} />
      </div>
    );
  }

  return (
    <div className="screen">
      <HomeHeader />
      <QuickEntryBar />
      <PeriodSelector />

      <section className="hero" aria-label="Resumen del período">
        <span className="hero-label">Total gastado</span>
        <strong className="hero-total" data-testid="period-total">
          {formatCOP(stats.total)}
        </strong>
        <div className="hero-meta">
          <span>
            <strong data-testid="period-count">{stats.count}</strong> {stats.count === 1 ? 'gasto' : 'gastos'}
          </span>
          <span>
            <strong>{formatCOP(stats.dailyAverage)}</strong> por día
          </span>
        </div>
        <div className="hero-compare" data-testid="period-comparison">
          {comparison.change === null ? (
            <span>Sin gastos en el período anterior para comparar</span>
          ) : (
            <>
              <DeltaBadge change={comparison.change} />
              <span>
                vs {formatCOP(comparison.previous)} {comparison.ranges.partial ? 'a esta altura del' : 'en el'} período anterior (
                {formatRange(comparison.ranges.previous)})
              </span>
            </>
          )}
        </div>
      </section>

      {stats.count === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="Sin gastos en este período">
            <p>Cambia el período o registra un gasto.</p>
          </EmptyState>
        </Card>
      ) : (
        <div className="stat-grid">
          <div className="stat-card">
            <span className="stat-label">Gasto máximo</span>
            <strong className="stat-value">{stats.max ? formatCOP(stats.max.amount) : '—'}</strong>
            <span className="stat-detail">{stats.max ? `${stats.max.description} · ${formatShortDate(stats.max.date)}` : ''}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Mayor categoría</span>
            <strong className="stat-value">
              {top ? (
                <>
                  <EntityIcon icon={top.icon} size={18} color={top.color} className="inline-icon entity-icon" /> {top.name}
                </>
              ) : (
                '—'
              )}
            </strong>
            <span className="stat-detail">
              {stats.topCategory ? `${formatCOP(stats.topCategory.total)} · ${Math.round(stats.topCategory.share * 100)}%` : ''}
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Promedio por gasto</span>
            <strong className="stat-value">{formatCOP(stats.averagePerExpense)}</strong>
            <span className="stat-detail">en {stats.count} {stats.count === 1 ? 'registro' : 'registros'}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">{comparison.projected !== null ? 'Proyección al cierre' : 'Período cerrado'}</span>
            <strong className="stat-value">{formatCOP(comparison.projected ?? stats.total)}</strong>
            <span className="stat-detail">{comparison.projected !== null ? 'al ritmo actual' : formatRange(range)}</span>
          </div>
        </div>
      )}

      <PendingRecurringCard />

      {budgets.length > 0 ? (
        <Card title="Presupuestos" action={<a href={`#${ROUTES.budgets}`} className="link">Gestionar</a>}>
          <div className="budget-list">
            {budgets.slice(0, HOME_BUDGETS).map((s) => (
              <BudgetCard key={s.budget.id} status={s} compact />
            ))}
          </div>
        </Card>
      ) : (
        <BudgetTeaser hasBudgets={data.budgets.length > 0} />
      )}

      {stats.count > 0 && (
        <>
          <Card title="Por categoría" action={<a href={`#${ROUTES.analysis}`} className="link">Ver análisis</a>}>
            <BreakdownList
              rows={rows.categories(stats.byCategory.slice(0, TOP_CATEGORIES))}
              extra={(row) => (
                <a className="link" href={`#${buildPath(ROUTES.expenses, { categoria: row.id, desde: range.start, hasta: range.end })}`}>
                  Ver gastos
                </a>
              )}
            />
          </Card>
          <Card title="Evolución">
            <EvolutionChart series={stats.series} granularity={stats.granularity} today={today} />
          </Card>
        </>
      )}

      <Card title="Gastos recientes" action={<a href={`#${ROUTES.expenses}`} className="link">Ver todos</a>}>
        <ul className="expense-list">
          {recent.map((e) => (
            <ExpenseRow key={e.id} expense={e} showDate />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function HomeHeader() {
  return (
    <header className="home-header">
      <h1>
        Smart<span>Gastos</span>
      </h1>
    </header>
  );
}

/** Recurrentes vencidos o de los próximos 7 días, con acciones para registrarlos u omitirlos. */
function PendingRecurringCard() {
  const { data, today } = useApp();
  const pending = pendingRecurring(data.recurring, today);
  if (pending.length === 0) return null;
  const due = pending.filter((s) => s.state !== 'upcoming').length;
  return (
    <Card
      title={due > 0 ? `Pagos recurrentes pendientes (${due})` : 'Próximos pagos recurrentes'}
      action={
        <a href={`#${ROUTES.recurring}`} className="link">
          Gestionar
        </a>
      }
    >
      <ul className="expense-list" data-testid="pending-recurring">
        {pending.map((s) => (
          <RecurringItem key={s.recurring.id} status={s} />
        ))}
      </ul>
    </Card>
  );
}

/** Invitación discreta a crear presupuestos (o aviso de que todos están desactivados). */
function BudgetTeaser({ hasBudgets }: { hasBudgets: boolean }) {
  return (
    <a href={`#${ROUTES.budgets}`} className="teaser">
      <Icon name="target" />
      <span>
        <strong>{hasBudgets ? 'Tus presupuestos están desactivados' : 'Controla tus límites'}</strong>
        <span>{hasBudgets ? 'Actívalos para ver tu avance aquí.' : 'Crea un presupuesto mensual y recibe alertas al acercarte.'}</span>
      </span>
      <Icon name="chevronRight" size={18} />
    </a>
  );
}
