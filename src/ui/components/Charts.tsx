import type { ReactNode } from 'react';
import type { BreakdownRow } from '../../app/useAnalysis';
import type { BudgetLevel } from '../../domain/budgets';
import { formatMonth, formatShortDate } from '../../domain/dates';
import { formatCOP, formatCompactCOP } from '../../domain/money';
import type { Granularity, SeriesPoint } from '../../domain/stats';
import { EntityIcon } from './EntityIcon';

export interface Segment {
  id: string;
  label: string;
  value: number;
  color: string;
}

/** Gráfico de dona en SVG puro. */
export function DonutChart({ segments, centerLabel, centerValue }: { segments: Segment[]; centerLabel: string; centerValue: string }) {
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  let offset = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={`Distribución por categoría: ${centerValue}`}>
        <circle cx="80" cy="80" r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth="22" />
        {total > 0 &&
          segments.map((s) => {
            const length = (s.value / total) * circumference;
            const dash = `${Math.max(length - (segments.length > 1 ? 1.5 : 0), 0)} ${circumference}`;
            const circle = (
              <circle
                key={s.id}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth="22"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform="rotate(-90 80 80)"
              >
                <title>{`${s.label}: ${formatCOP(s.value)}`}</title>
              </circle>
            );
            offset += length;
            return circle;
          })}
      </svg>
      <div className="donut-center">
        <span>{centerLabel}</span>
        <strong>{centerValue}</strong>
      </div>
    </div>
  );
}

export interface Bar {
  key: string;
  /** Etiqueta del eje ('' para ocultarla). */
  label: string;
  value: number;
  /** Texto del tooltip. */
  title: string;
  highlight?: boolean;
}

/** Barras verticales genéricas en CSS, con línea de referencia opcional. */
export function BarChart({ bars, reference, ariaLabel }: { bars: Bar[]; reference?: { value: number; label: string }; ariaLabel: string }) {
  const max = Math.max(...bars.map((b) => b.value), reference?.value ?? 0, 0);
  const pct = (value: number) => (max > 0 ? (value / max) * 100 : 0);
  const withValue = bars.filter((b) => b.value > 0);
  return (
    <div className="bar-chart">
      {/* Alternativa textual: los lectores de pantalla leen la tabla en lugar de las barras. */}
      <table className="sr-only">
        <caption>
          {ariaLabel}
          {reference && reference.value > 0 ? `. ${reference.label}` : ''}
          {withValue.length === 0 ? '. Sin gastos.' : ''}
        </caption>
        <tbody>
          {withValue.map((b) => (
            <tr key={b.key}>
              <td>{b.title}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bar-chart-max" aria-hidden="true">
        {max > 0 ? formatCompactCOP(max) : ''}
      </div>
      <div className="bar-chart-bars" aria-hidden="true">
        {reference && reference.value > 0 && (
          <div className="bar-chart-reference" style={{ bottom: `${pct(reference.value)}%` }}>
            <span>{reference.label}</span>
          </div>
        )}
        {bars.map((b, i) => (
          <div key={b.key} className="bar-chart-col" title={b.title}>
            <div
              className={`bar-chart-bar${b.highlight ? ' highlight' : ''}`}
              style={{ height: `${Math.max(pct(b.value), b.value > 0 ? 2 : 0)}%` }}
            />
            <span className={`bar-chart-label${i === 0 ? ' start' : i === bars.length - 1 ? ' end' : ''}`}>{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Evolución del gasto: por día o por mes, con el promedio como referencia. */
export function EvolutionChart({ series, granularity, today }: { series: SeriesPoint[]; granularity: Granularity; today?: string }) {
  const label = (key: string) => (granularity === 'day' ? formatShortDate(key) : formatMonth(key));
  if (series.length === 1) {
    const only = series[0];
    return <p className="chart-single">{only ? `${label(only.key)}: ${formatCOP(only.total)}` : null}</p>;
  }
  const labelEvery = Math.max(1, Math.ceil(series.length / 7));
  const withSpend = series.filter((p) => p.total > 0);
  const average = withSpend.length ? Math.round(withSpend.reduce((s, p) => s + p.total, 0) / withSpend.length) : 0;
  const currentKey = today ? (granularity === 'day' ? today : today.slice(0, 7)) : '';
  return (
    <BarChart
      ariaLabel="Evolución del gasto"
      bars={series.map((p, i) => ({
        key: p.key,
        // Etiquetas espaciadas; la última siempre se muestra y la anterior se omite si quedaría encima.
        label:
          i === series.length - 1 || (i % labelEvery === 0 && series.length - 1 - i > labelEvery) ? label(p.key) : '',
        value: p.total,
        title: `${label(p.key)}: ${formatCOP(p.total)}`,
        highlight: p.key === currentKey,
      }))}
      reference={withSpend.length > 1 ? { value: average, label: `Prom. ${formatCompactCOP(average)}` } : undefined}
    />
  );
}

/** Variación frente al período anterior. Más gasto = rojo, menos gasto = verde. */
export function DeltaBadge({ change, compact = false }: { change: number | null; compact?: boolean }) {
  if (change === null) return compact ? null : <span className="delta delta-none">Sin datos previos</span>;
  const pct = Math.round(change * 100);
  if (pct === 0) return <span className="delta delta-flat">= {compact ? '' : 'igual'}</span>;
  const up = pct > 0;
  return (
    <span className={`delta ${up ? 'delta-up' : 'delta-down'}`} title="Frente al período anterior">
      {up ? '▲' : '▼'} {Math.abs(pct)}%
    </span>
  );
}

export function ProgressBar({ ratio, level, label }: { ratio: number; level: BudgetLevel; label: string }) {
  return (
    <span
      className={`progress progress-${level}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(ratio, 1) * 100)}
    >
      <span className="progress-fill" style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
    </span>
  );
}

/** Lista con barras horizontales proporcionales (categorías, cuentas, métodos). */
export function BreakdownList({ rows, extra }: { rows: BreakdownRow[]; extra?: (row: BreakdownRow) => ReactNode }) {
  return (
    <ul className="breakdown">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="breakdown-head">
            <span className="breakdown-name">
              <EntityIcon icon={r.icon} size={16} fallback="help" color={r.color} className="breakdown-icon entity-icon" /> {r.label}
            </span>
            <span className="breakdown-value">{formatCOP(r.value)}</span>
          </div>
          <div className="breakdown-track">
            <div className="breakdown-fill" style={{ width: `${r.share * 100}%`, background: r.color }} />
          </div>
          <div className="breakdown-meta">
            <span>
              {Math.round(r.share * 100)}% · {r.count} {r.count === 1 ? 'gasto' : 'gastos'}
            </span>
            {extra?.(r)}
          </div>
        </li>
      ))}
    </ul>
  );
}
