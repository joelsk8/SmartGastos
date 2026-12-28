import { useState, type CSSProperties, type ReactNode } from 'react';
import type { BreakdownRow } from '../../app/useAnalysis';
import type { BudgetLevel } from '../../domain/budgets';
import { formatMonth, formatShortDate, WEEKDAY_SHORT, weekdayIndex } from '../../domain/dates';
import { formatCOP, formatCompactCOP } from '../../domain/money';
import type { BalancePoint } from '../../domain/ledger';
import type { Granularity, SeriesPoint } from '../../domain/stats';
import { BigNumber } from './BigNumber';
import { IconDisc } from './IconDisc';

export interface Segment {
  id: string;
  label: string;
  value: number;
  color: string;
}

const MAX_SEGMENTS = 5;

/** Deja las partes principales y agrupa el resto, para que el gráfico se lea de un vistazo. */
export function foldSegments(segments: Segment[]): Segment[] {
  if (segments.length <= MAX_SEGMENTS + 1) return segments;
  const rest = segments.slice(MAX_SEGMENTS).reduce((sum, s) => sum + s.value, 0);
  return [...segments.slice(0, MAX_SEGMENTS), { id: 'rest', label: 'Otras categorías', value: rest, color: 'var(--text-muted)' }];
}

/** Franja horizontal proporcional. Decorativa: la lista que la acompaña trae los valores. */
export function ShareBar({ segments }: { segments: Segment[] }) {
  return (
    <div className="share-bar" aria-hidden="true">
      {foldSegments(segments).map((s) => (
        <span key={s.id} title={`${s.label}: ${formatCOP(s.value)}`} style={{ flexGrow: s.value, flexBasis: 0, '--c': s.color } as CSSProperties} />
      ))}
    </div>
  );
}

/** Gráfico de dona en SVG puro. */
export function DonutChart({ segments: all, centerLabel, centerValue }: { segments: Segment[]; centerLabel: string; centerValue: string }) {
  const segments = foldSegments(all);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  let offset = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={`Distribución por categoría: ${centerValue}`}>
        <circle cx="80" cy="80" r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth="20" />
        {total > 0 &&
          segments.map((s) => {
            const length = (s.value / total) * circumference;
            const dash = `${Math.max(length - (segments.length > 1 ? 2 : 0), 0)} ${circumference}`;
            const circle = (
              <circle
                key={s.id}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth="20"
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
        <BigNumber value={centerValue} />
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
  /** Se lee en la tabla alternativa aunque su valor sea 0 (por defecto, solo si es mayor). */
  known?: boolean;
}

/** Barras verticales genéricas en CSS, con línea de referencia opcional. */
export function BarChart({ bars, reference, ariaLabel, labelAll = false, emptyText = 'Sin gastos.' }: { emptyText?: string; bars: Bar[]; reference?: { value: number; label: string }; ariaLabel: string; labelAll?: boolean }) {
  // Al pasar o tocar una barra, su valor reemplaza la referencia del máximo.
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(...bars.map((b) => b.value), reference?.value ?? 0, 0);
  const pct = (value: number) => (max > 0 ? (value / max) * 100 : 0);
  const withValue = bars.filter((b) => b.known ?? b.value > 0);
  return (
    <div className={`bar-chart${labelAll ? ' bar-chart-even' : ''}`}>
      {/* Alternativa textual: los lectores de pantalla leen la tabla en lugar de las barras. */}
      <table className="sr-only">
        <caption>
          {ariaLabel}
          {reference && reference.value > 0 ? `. ${reference.label}` : ''}
          {withValue.length === 0 ? `. ${emptyText}` : ''}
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
        {bars.find((b) => b.key === active)?.title ?? (max > 0 ? [`Máx. ${formatCompactCOP(max)}`, reference?.label].filter(Boolean).join(' · ') : '')}
      </div>
      <div className="bar-chart-bars" aria-hidden="true" onPointerLeave={() => setActive(null)}>
        {reference && reference.value > 0 && (
          <div className="bar-chart-reference" style={{ bottom: `${pct(reference.value)}%` }} />
        )}
        {bars.map((b, i) => (
          <div key={b.key} className={`bar-chart-col${b.key === active ? ' active' : ''}`} onPointerEnter={() => setActive(b.key)}>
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
  const withSpend = series.filter((p) => p.total > 0);
  const average = withSpend.length ? Math.round(withSpend.reduce((s, p) => s + p.total, 0) / withSpend.length) : 0;
  const currentKey = today ? (granularity === 'day' ? today : today.slice(0, 7)) : '';
  return (
    <BarChart
      ariaLabel="Evolución del gasto"
      bars={series.map((p, i) => ({
        key: p.key,
        label: axisLabel(i, series.length, label(p.key)),
        value: p.total,
        title: `${label(p.key)}: ${formatCOP(p.total)}`,
        highlight: p.key === currentKey,
      }))}
      reference={withSpend.length > 1 ? { value: average, label: `Prom. ${formatCompactCOP(average)}` } : undefined}
    />
  );
}

/** Etiqueta de eje espaciada: la última siempre se muestra y la anterior se omite si quedaría encima. */
function axisLabel(index: number, count: number, text: string): string {
  const every = Math.max(1, Math.ceil(count / 4));
  return index === count - 1 || (index % every === 0 && count - 1 - index > every) ? text : '';
}

/** Dinero disponible al cierre de cada día o mes. Las fechas futuras quedan vacías. */
export function BalanceChart({ series, granularity }: { series: BalancePoint[]; granularity: Granularity }) {
  const label = (key: string) => (granularity === 'day' ? formatShortDate(key) : formatMonth(key));
  const last = series.filter((p) => p.balance !== null).at(-1);
  if (!last) return <p className="card-note">No hay saldos conocidos en este período.</p>;
  if (series.length === 1) return <p className="chart-single">{`${label(last.key)}: ${formatCOP(last.balance ?? 0)}`}</p>;
  return (
    <BarChart
      ariaLabel="Evolución del dinero disponible"
      emptyText="Sin saldo."
      bars={series.map((p, i) => ({
        key: p.key,
        label: axisLabel(i, series.length, label(p.key)),
        value: Math.max(p.balance ?? 0, 0),
        title: p.balance === null ? `${label(p.key)}: sin dato` : `${label(p.key)}: ${formatCOP(p.balance)}`,
        known: p.balance !== null,
        highlight: p === last,
      }))}
    />
  );
}

/** Calendario del período: a más gasto en el día, color más intenso. */
export function SpendCalendar({ series, today }: { series: SeriesPoint[]; today: string }) {
  const spent = series.filter((p) => p.total > 0).map((p) => p.total).sort((a, b) => a - b);
  // Por posición y no por valor: un arriendo no debe dejar el resto de los días sin color.
  const level = (total: number) => (total > 0 ? Math.ceil(((spent.lastIndexOf(total) + 1) / spent.length) * 4) : 0);
  const best = series.reduce<SeriesPoint | null>((top, p) => (p.total > (top?.total ?? 0) ? p : top), null);
  const free = series.filter((p) => p.total === 0 && p.key <= today).length;
  return (
    <>
      <div className="heatmap" aria-hidden="true">
        {WEEKDAY_SHORT.map((d) => (
          <span key={d} className="heat-head">
            {d}
          </span>
        ))}
        {series.map((p, i) => (
          <span
            key={p.key}
            className={`heat-cell heat-${level(p.total)}`}
            title={`${formatShortDate(p.key)}: ${formatCOP(p.total)}`}
            style={i === 0 ? { gridColumnStart: weekdayIndex(p.key) + 1 } : undefined}
          >
            {Number(p.key.slice(8))}
          </span>
        ))}
      </div>
      <div className="heat-legend" aria-hidden="true">
        Menos <i className="heat-1" /> <i className="heat-2" /> <i className="heat-3" /> <i className="heat-4" /> Más
      </div>
      {best && (
        <p className="card-note">
          Tu día más alto fue el <strong>{formatShortDate(best.key)}</strong> con <strong>{formatCOP(best.total)}</strong>.{' '}
          {free > 0 && `${free} ${free === 1 ? 'día' : 'días'} sin gastos.`}
        </p>
      )}
    </>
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
          <IconDisc icon={r.icon} color={r.color} fallback="help" />
          <div className="breakdown-body">
            <div className="breakdown-head">
              <span className="breakdown-name">{r.label}</span>
              <span className="breakdown-value">{formatCOP(r.value)}</span>
            </div>
            <div className="breakdown-track">
              <div className="breakdown-fill" style={{ width: `${r.share * 100}%`, '--c': r.color } as CSSProperties} />
            </div>
            <div className="breakdown-meta">
              <span>
                {Math.round(r.share * 100)}% · {r.count} {r.count === 1 ? 'gasto' : 'gastos'}
              </span>
              {extra?.(r)}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
