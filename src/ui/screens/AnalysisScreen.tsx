import { useState, type CSSProperties } from 'react';
import { useApp } from '../../app/AppContext';
import { buildPath, ROUTES } from '../../app/router';
import { useBreakdownRows, usePeriodAnalysis } from '../../app/useAnalysis';
import { useLookups } from '../../app/useLookups';
import { formatRange, WEEKDAY_SHORT } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import { NO_SUBCATEGORY, type CategoryAnalysis } from '../../domain/stats';
import { BigNumber } from '../components/BigNumber';
import { BarChart, BreakdownList, DeltaBadge, DonutChart, EvolutionChart, SpendCalendar } from '../components/Charts';
import { ExpenseRow } from '../components/ExpenseRow';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { IconDisc } from '../components/IconDisc';
import { PeriodSelector } from '../components/PeriodSelector';
import { Card, ScreenHeader } from '../components/ScreenHeader';

export function AnalysisScreen() {
  const { range, today } = useApp();
  const rows = useBreakdownRows();
  const analysis = usePeriodAnalysis();
  const { stats, comparison } = analysis;
  const categoryRows = rows.categories(stats.byCategory);
  // El calendario necesita más de una semana y detalle por día.
  const showCalendar = stats.granularity === 'day' && stats.series.length > 7;
  const busiestDay = analysis.weekdays.reduce((best, d) => (d.total > best.total ? d : best), analysis.weekdays[0] ?? { weekday: 0, total: 0, count: 0 });

  return (
    <div className="screen screen-wide">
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
          <section className="hero hero-contrast" aria-label="Resumen">
            <span className="hero-label">Total del período</span>
            <BigNumber value={formatCOP(stats.total)} />
            <div className="hero-compare">
              <span className="notch">
                <DeltaBadge change={comparison.change} />
              </span>
              vs {formatCOP(comparison.previous)} en el período anterior ({formatRange(comparison.ranges.previous)}
              {comparison.ranges.partial ? ', mismos días' : ''})
            </div>
            <dl className="summary-grid">
              <div>
                <dt>{comparison.projected !== null ? 'Proyección al cierre' : 'Período cerrado'}</dt>
                <dd>{formatCOP(comparison.projected ?? stats.total)}</dd>
              </div>
              <div>
                <dt>Promedio diario</dt>
                <dd>{formatCOP(stats.dailyAverage)}</dd>
              </div>
              <div>
                <dt>Promedio por gasto</dt>
                <dd>{formatCOP(stats.averagePerExpense)}</dd>
              </div>
              <div>
                <dt>Gastos</dt>
                <dd>{stats.count}</dd>
              </div>
            </dl>
          </section>

          <div className="columns">
            <div className="column">
              <Card title="Evolución del gasto" order={1}>
                <EvolutionChart series={stats.series} granularity={stats.granularity} today={today} />
                <p className="card-note">
                  {stats.granularity === 'day' ? 'Total por día.' : 'Total por mes.'} La línea punteada es el promedio de los{' '}
                  {stats.granularity === 'day' ? 'días' : 'meses'} con gasto.
                </p>
              </Card>

              <Card title="Ranking de categorías" order={3}>
                <DonutChart segments={categoryRows} centerLabel={`${stats.count} ${stats.count === 1 ? 'gasto' : 'gastos'}`} centerValue={formatCOP(stats.total)} />
                <ol className="ranking">
                  {analysis.categories.map((c) => (
                    <CategoryRankRow key={c.id} category={c} range={range} />
                  ))}
                </ol>
              </Card>

              <Card title="Gastos más altos" order={7}>
                <ul className="expense-list">
                  {analysis.topExpenses.map((e) => (
                    <ExpenseRow key={e.id} expense={e} showDate />
                  ))}
                </ul>
              </Card>
            </div>

            <div className="column">
              {showCalendar && (
                <Card title="Días de mayor gasto" order={2}>
                  <SpendCalendar series={stats.series} today={today} />
                </Card>
              )}

              <Card title="Por día de la semana" order={4}>
                <BarChart
                  labelAll
                  ariaLabel="Gasto por día de la semana"
                  bars={analysis.weekdays.map((d) => ({
                    key: String(d.weekday),
                    label: WEEKDAY_SHORT[d.weekday] ?? '',
                    value: d.total,
                    title: `${WEEKDAY_SHORT[d.weekday]}: ${formatCOP(d.total)} en ${d.count} ${d.count === 1 ? 'gasto' : 'gastos'}`,
                    highlight: d.weekday === busiestDay.weekday && d.total > 0,
                  }))}
                />
                {busiestDay.total > 0 && (
                  <p className="card-note">
                    El día de mayor gasto es el <strong>{WEEKDAY_SHORT[busiestDay.weekday]?.toLowerCase()}</strong> ({formatCOP(busiestDay.total)}).
                  </p>
                )}
              </Card>

              <Card title="Por cuenta" order={5}>
                <BreakdownList rows={rows.accounts(analysis.accounts)} />
              </Card>

              <Card title="Por método de pago" order={6}>
                <BreakdownList rows={rows.paymentMethods(analysis.paymentMethods)} />
              </Card>

              {analysis.frequent.length > 0 && (
                <Card title="Gastos más frecuentes" order={8}>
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
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function CategoryRankRow({ category, range }: { category: CategoryAnalysis; range: { start: string; end: string } }) {
  const lookups = useLookups();
  const [open, setOpen] = useState(false);
  const c = lookups.category(category.id);
  const subName = (id: string) => (id === NO_SUBCATEGORY ? 'Sin subcategoría' : c.subcategories.find((s) => s.id === id)?.name ?? 'Eliminada');

  return (
    <li className="rank-row">
      <button type="button" className="rank-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <IconDisc icon={c.icon} color={c.color} />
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
        <div className="breakdown-fill" style={{ width: `${category.share * 100}%`, '--c': c.color } as CSSProperties} />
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
