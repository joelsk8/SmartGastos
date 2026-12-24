import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { buildPath, ROUTES } from '../../app/router';
import { useBreakdownRows, usePeriodAnalysis } from '../../app/useAnalysis';
import { useLookups } from '../../app/useLookups';
import { formatRange, WEEKDAY_SHORT } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { NO_SUBCATEGORY, type CategoryAnalysis } from '../../domain/stats';
import { BarChart, BreakdownList, DeltaBadge, DonutChart, EvolutionChart } from '../components/Charts';
import { ExpenseRow } from '../components/ExpenseRow';
import { EntityIcon } from '../components/EntityIcon';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { PeriodSelector } from '../components/PeriodSelector';
import { Card, ScreenHeader } from '../components/ScreenHeader';

export function AnalysisScreen() {
  const { range, today } = useApp();
  const rows = useBreakdownRows();
  const analysis = usePeriodAnalysis();
  const { stats, comparison } = analysis;
  const categoryRows = rows.categories(stats.byCategory);
  const busiestDay = analysis.weekdays.reduce((best, d) => (d.total > best.total ? d : best), analysis.weekdays[0] ?? { weekday: 0, total: 0, count: 0 });

  return (
    <div className="screen">
      <ScreenHeader title="Análisis" />
      <PeriodSelector />

      {stats.count === 0 ? (
        <Card>
          <EmptyState icon="chart" title="Sin gastos en este período">
            <p>Cambia el período o registra un gasto.</p>
          </EmptyState>
        </Card>
      ) : (
        <>
          <Card title="Resumen">
            <dl className="summary-grid">
              <div>
                <dt>Total</dt>
                <dd>{formatCOP(stats.total)}</dd>
              </div>
              <div>
                <dt>Gastos</dt>
                <dd>{stats.count}</dd>
              </div>
              <div>
                <dt>Promedio diario</dt>
                <dd>{formatCOP(stats.dailyAverage)}</dd>
              </div>
              <div>
                <dt>Promedio por gasto</dt>
                <dd>{formatCOP(stats.averagePerExpense)}</dd>
              </div>
              <div className="summary-wide">
                <dt>Frente al período anterior</dt>
                <dd>
                  <DeltaBadge change={comparison.change} />{' '}
                  <span className="muted">
                    {formatCOP(comparison.previous)} ({formatRange(comparison.ranges.previous)}
                    {comparison.ranges.partial ? ', mismos días' : ''})
                  </span>
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="Ranking de categorías">
            <DonutChart segments={categoryRows} centerLabel={`${stats.count} gastos`} centerValue={formatCOP(stats.total)} />
            <ol className="ranking">
              {analysis.categories.map((c, i) => (
                <CategoryRankRow key={c.id} rank={i + 1} category={c} range={range} />
              ))}
            </ol>
          </Card>

          <Card title="Evolución del gasto">
            <EvolutionChart series={stats.series} granularity={stats.granularity} today={today} />
            <p className="card-note">
              {stats.granularity === 'day' ? 'Total por día.' : 'Total por mes.'} La línea punteada es el promedio de los días con gasto.
            </p>
          </Card>

          <Card title="Por día de la semana">
            <BarChart
              ariaLabel="Gasto por día de la semana"
              bars={analysis.weekdays.map((d) => ({
                key: String(d.weekday),
                label: WEEKDAY_SHORT[d.weekday] ?? '',
                value: d.total,
                title: `${WEEKDAY_SHORT[d.weekday]}: ${formatCOP(d.total)} en ${d.count} gastos`,
                highlight: d.weekday === busiestDay.weekday && d.total > 0,
              }))}
            />
            {busiestDay.total > 0 && (
              <p className="card-note">
                El día de mayor gasto es el <strong>{WEEKDAY_SHORT[busiestDay.weekday]?.toLowerCase()}</strong> ({formatCOP(busiestDay.total)}).
              </p>
            )}
          </Card>

          <Card title="Por cuenta">
            <BreakdownList rows={rows.accounts(analysis.accounts)} />
          </Card>

          <Card title="Por método de pago">
            <BreakdownList rows={rows.paymentMethods(analysis.paymentMethods)} />
          </Card>

          <Card title="Gastos más altos">
            <ul className="expense-list">
              {analysis.topExpenses.map((e) => (
                <ExpenseRow key={e.id} expense={e} showDate />
              ))}
            </ul>
          </Card>

          {analysis.frequent.length > 0 && (
            <Card title="Gastos más frecuentes">
              <ol className="frequent">
                {analysis.frequent.map((f) => (
                  <li key={f.description}>
                    <span className="frequent-name">{f.description}</span>
                    <span className="frequent-meta">
                      {f.count} veces · {formatCOP(f.total)}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function CategoryRankRow({ rank, category, range }: { rank: number; category: CategoryAnalysis; range: { start: string; end: string } }) {
  const lookups = useLookups();
  const [open, setOpen] = useState(false);
  const c = lookups.category(category.id);
  const subName = (id: string) => (id === NO_SUBCATEGORY ? 'Sin subcategoría' : c.subcategories.find((s) => s.id === id)?.name ?? 'Eliminada');

  return (
    <li className="rank-row">
      <button type="button" className="rank-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="rank-num">{rank}</span>
        <span className="rank-icon" style={{ background: `${c.color}22`, ['--icon-color' as string]: c.color }} aria-hidden="true">
          <EntityIcon icon={c.icon} size={18} className="entity-icon" />
        </span>
        <span className="rank-main">
          <span className="rank-name">{c.name}</span>
          <span className="rank-meta">
            {Math.round(category.share * 100)}% · {category.count} {category.count === 1 ? 'gasto' : 'gastos'}
          </span>
        </span>
        <span className="rank-side">
          <span className="rank-value">{formatCOP(category.total)}</span>
          <DeltaBadge change={category.change} compact />
        </span>
        <Icon name="chevronRight" size={16} className={`rank-chevron${open ? ' open' : ''}`} />
      </button>
      <div className="breakdown-track">
        <div className="breakdown-fill" style={{ width: `${category.share * 100}%`, background: c.color }} />
      </div>
      {open && (
        <div className="rank-detail">
          <ul>
            {category.subcategories.map((s) => (
              <li key={s.id || 'none'}>
                <span>{subName(s.id)}</span>
                <span>
                  {formatCOP(s.total)} <span className="muted">· {Math.round(s.share * 100)}%</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="muted">
            Período anterior: {formatCOP(category.previous)}
          </p>
          <a className="link" href={`#${buildPath(ROUTES.expenses, { categoria: category.id, desde: range.start, hasta: range.end })}`}>
            Ver gastos de {c.name}
          </a>
        </div>
      )}
    </li>
  );
}
