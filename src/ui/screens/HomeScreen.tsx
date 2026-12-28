import { useState, type ReactNode } from 'react';
import { useApp } from '../../app/AppContext';
import { buildPath, ROUTES } from '../../app/router';
import { useBreakdownRows, useBudgetStatuses, usePeriodAnalysis, usePeriodMoney, usePosition } from '../../app/useAnalysis';
import { useLookups } from '../../app/useLookups';
import { formatRange, formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { pendingRecurring } from '../../domain/recurring';
import { RecurringItem } from '../recurring/RecurringItem';
import { BudgetCard } from '../budgets/BudgetCard';
import { BigNumber } from '../components/BigNumber';
import { BalanceChart, BreakdownList, DeltaBadge, EvolutionChart, ShareBar } from '../components/Charts';
import { ExpenseRow } from '../components/ExpenseRow';
import { EntityIcon } from '../components/EntityIcon';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { MoneyCard } from '../home/MoneyCard';
import { SmartSummary } from '../home/SmartSummary';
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
  const analysis = usePeriodAnalysis();
  const { stats, comparison } = analysis;
  const { income, net, balance } = usePeriodMoney(analysis);
  const position = usePosition();
  const [chart, setChart] = useState<'spend' | 'balance'>('spend');
  const budgets = useBudgetStatuses();
  const recent = data.expenses.slice(0, RECENT_COUNT);
  const top = stats.topCategory ? lookups.category(stats.topCategory.id) : null;
  const isEmpty =
    data.expenses.length + data.incomes.length + data.receivables.length === 0 && position.available === null && position.debt === 0;

  if (isEmpty) {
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
        <MoneyCard position={position} />
        <PendingRecurringCard />
        <BudgetTeaser hasBudgets={data.budgets.length > 0} />
      </div>
    );
  }

  return (
    <div className="screen screen-wide">
      <HomeHeader />
      <div className="columns">
        <div className="column">
          <QuickEntryBar />
          <MoneyCard position={position} />
          <PeriodSelector />

          <section className="hero" aria-label="Resumen del período">
            <span className="hero-label">Total gastado</span>
            <BigNumber value={formatCOP(stats.total)} testId="period-total" />
            {/* La muesca se posiciona contra .hero; aquí queda junto al texto que la explica. */}
            <div className="hero-compare" data-testid="period-comparison">
              {comparison.change === null ? (
                <span>Sin gastos en el período anterior para comparar</span>
              ) : (
                <>
                  <span className="notch">
                    <DeltaBadge change={comparison.change} />
                  </span>
                  <span>
                    vs {formatCOP(comparison.previous)} {comparison.ranges.partial ? 'a esta altura del' : 'en el'} período anterior (
                    {formatRange(comparison.ranges.previous)})
                  </span>
                </>
              )}
            </div>
            <div className="hero-facts even">
              <a href={`#${ROUTES.incomes}`}>
                Ingresos
                <BigNumber value={formatCOP(income)} testId="period-income" />
              </a>
              <span>
                Ingresos − gastos
                <BigNumber value={formatCOP(net)} testId="period-net" />
              </span>
            </div>
            <div className="hero-facts">
              <span>
                <strong data-testid="period-count">{stats.count}</strong> {stats.count === 1 ? 'gasto' : 'gastos'}
              </span>
              <span>
                <strong>{formatCOP(stats.dailyAverage)}</strong> por día
              </span>
            </div>
          </section>

          <SmartSummary analysis={analysis} income={income} />

          {stats.count === 0 ? (
            <Card>
              <EmptyState icon="calendar" title="Sin gastos en este período">
                <p>Cambia el período o registra un gasto.</p>
              </EmptyState>
            </Card>
          ) : (
            <div className="stat-grid">
              <StatCard
                tone="lilac"
                icon={<Icon name="trending" size={20} />}
                label={comparison.projected !== null ? 'Proyección al cierre' : 'Período cerrado'}
                value={formatCOP(comparison.projected ?? stats.total)}
                detail={comparison.projected !== null ? 'al ritmo actual' : formatRange(range)}
              />
              <StatCard
                tone="lime"
                icon={<EntityIcon icon={top?.icon} size={20} />}
                label="Mayor categoría"
                value={top?.name ?? '—'}
                detail={stats.topCategory ? `${formatCOP(stats.topCategory.total)} · ${Math.round(stats.topCategory.share * 100)}%` : ''}
              />
              <StatCard
                tone="coral"
                icon={<Icon name="arrowUp" size={20} />}
                label="Gasto máximo"
                value={stats.max ? formatCOP(stats.max.amount) : '—'}
                detail={stats.max ? `${stats.max.description} · ${formatShortDate(stats.max.date)}` : ''}
              />
              <StatCard
                tone="sky"
                icon={<Icon name="receipt" size={20} />}
                label="Promedio por gasto"
                value={formatCOP(stats.averagePerExpense)}
                detail={`en ${stats.count} ${stats.count === 1 ? 'registro' : 'registros'}`}
              />
            </div>
          )}
        </div>

        <div className="column">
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
            <Card title="Por categoría" action={<a href={`#${ROUTES.analysis}`} className="link">Ver análisis</a>}>
              <ShareBar segments={rows.categories(stats.byCategory)} />
              <BreakdownList
                rows={rows.categories(stats.byCategory.slice(0, TOP_CATEGORIES))}
                extra={(row) => (
                  <a className="link" href={`#${buildPath(ROUTES.expenses, { categoria: row.id, desde: range.start, hasta: range.end })}`}>
                    Ver gastos<span className="sr-only"> de {row.label}</span>
                  </a>
                )}
              />
            </Card>
          )}

          {(stats.count > 0 || position.available !== null) && (
            <Card title="Evolución">
              {position.available !== null && (
                <div className="chart-switch" role="group" aria-label="Qué mostrar">
                  {(['spend', 'balance'] as const).map((id) => (
                    <button key={id} type="button" className={`chip${chart === id ? ' selected' : ''}`} aria-pressed={chart === id} onClick={() => setChart(id)}>
                      {id === 'spend' ? 'Gasto' : 'Disponible'}
                    </button>
                  ))}
                </div>
              )}
              {chart === 'balance' && position.available !== null ? (
                <BalanceChart series={balance} granularity={stats.granularity} />
              ) : (
                <EvolutionChart series={stats.series} granularity={stats.granularity} today={today} />
              )}
            </Card>
          )}

          {recent.length > 0 && (
            <Card title="Gastos recientes" action={<a href={`#${ROUTES.expenses}`} className="link">Ver todos</a>}>
              <ul className="expense-list">
                {recent.map((e) => (
                  <ExpenseRow key={e.id} expense={e} showDate />
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Buenos días';
  return hour >= 12 && hour < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function HomeHeader() {
  const now = new Date();
  return (
    <header className="home-header">
      <div className="home-brand">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} width="36" height="36" alt="" />
        SmartGastos
        <span className="home-date">{now.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      </div>
      <h1>{greeting(now.getHours())}</h1>
    </header>
  );
}

interface StatCardProps {
  tone: 'lilac' | 'lime' | 'coral' | 'sky';
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}

function StatCard({ tone, icon, label, value, detail }: StatCardProps) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <div className="stat-top">
        <span className="disc disc-small" aria-hidden="true">
          {icon}
        </span>
      </div>
      <span className="stat-label">{label}</span>
      <div className="stat-value">
        <BigNumber value={value} />
      </div>
      <span className="stat-detail">{detail}</span>
    </div>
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
      <span className="disc" aria-hidden="true">
        <Icon name="target" />
      </span>
      <span>
        <strong>{hasBudgets ? 'Tus presupuestos están desactivados' : 'Controla tus límites'}</strong>
        <span>{hasBudgets ? 'Actívalos para ver tu avance aquí.' : 'Crea un presupuesto mensual y recibe alertas al acercarte.'}</span>
      </span>
      <Icon name="chevronRight" size={18} />
    </a>
  );
}
