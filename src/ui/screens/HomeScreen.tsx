import { useMemo } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { useLookups } from '../../app/useLookups';
import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { computePeriodStats } from '../../domain/stats';
import { BreakdownList, EvolutionChart } from '../components/Charts';
import { ExpenseRow } from '../components/ExpenseRow';
import { EmptyState } from '../components/Feedback';
import { PeriodSelector } from '../components/PeriodSelector';
import { QuickEntryBar } from '../components/QuickEntryBar';
import { Card } from '../components/ScreenHeader';

const RECENT_COUNT = 5;
const TOP_CATEGORIES = 5;

export function HomeScreen() {
  const { data, range, today } = useApp();
  const lookups = useLookups();
  const stats = useMemo(() => computePeriodStats(data.expenses, range, today), [data.expenses, range, today]);
  const recent = data.expenses.slice(0, RECENT_COUNT);
  const top = stats.topCategory ? lookups.category(stats.topCategory.id) : null;

  return (
    <div className="screen">
      <header className="home-header">
        <h1>
          Smart<span>Gastos</span>
        </h1>
      </header>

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
            <strong>{formatCOP(stats.dailyAverage)}</strong> promedio diario
          </span>
        </div>
      </section>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Gasto máximo</span>
          <strong className="stat-value">{stats.max ? formatCOP(stats.max.amount) : '—'}</strong>
          <span className="stat-detail">
            {stats.max ? `${stats.max.description} · ${formatShortDate(stats.max.date)}` : 'Sin gastos'}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Mayor categoría</span>
          <strong className="stat-value">{top ? `${top.icon} ${top.name}` : '—'}</strong>
          <span className="stat-detail">
            {stats.topCategory ? `${formatCOP(stats.topCategory.total)} · ${Math.round(stats.topCategory.share * 100)}%` : 'Sin gastos'}
          </span>
        </div>
      </div>

      {stats.count > 0 && (
        <>
          <Card title="Por categoría" action={<a href={`#${ROUTES.analysis}`} className="link">Ver análisis</a>}>
            <BreakdownList
              rows={stats.byCategory.slice(0, TOP_CATEGORIES).map((g) => {
                const c = lookups.category(g.id);
                return { id: g.id, label: c.name, icon: c.icon, color: c.color, value: g.total, count: g.count, share: g.share };
              })}
            />
          </Card>
          <Card title="Evolución">
            <EvolutionChart series={stats.series} granularity={stats.granularity} />
          </Card>
        </>
      )}

      <Card title="Gastos recientes" action={recent.length > 0 && <a href={`#${ROUTES.expenses}`} className="link">Ver todos</a>}>
        {recent.length ? (
          <ul className="expense-list">
            {recent.map((e) => (
              <ExpenseRow key={e.id} expense={e} showDate />
            ))}
          </ul>
        ) : (
          <EmptyState icon="🧾" title="Aún no tienes gastos">
            <p>Toca el botón + para registrar el primero.</p>
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
