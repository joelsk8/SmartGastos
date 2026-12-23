import { formatMonth, formatShortDate } from '../../domain/dates';
import { formatCOP, formatCompactCOP } from '../../domain/money';
import type { Granularity, SeriesPoint } from '../../domain/stats';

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

/** Barras verticales para la evolución del gasto en el período. */
export function EvolutionChart({ series, granularity }: { series: SeriesPoint[]; granularity: Granularity }) {
  const max = Math.max(...series.map((p) => p.total), 0);
  const labelEvery = Math.max(1, Math.ceil(series.length / 7));
  const label = (key: string) => (granularity === 'day' ? formatShortDate(key) : formatMonth(key));
  if (series.length === 1) {
    const only = series[0];
    return <p className="chart-single">{only ? `${label(only.key)}: ${formatCOP(only.total)}` : null}</p>;
  }
  return (
    <div className="evolution">
      <div className="evolution-max">{max > 0 ? formatCompactCOP(max) : ''}</div>
      <div className="evolution-bars" role="img" aria-label="Evolución del gasto">
        {series.map((p, i) => (
          <div key={p.key} className="evolution-col" title={`${label(p.key)}: ${formatCOP(p.total)}`}>
            <div className="evolution-bar" style={{ height: max > 0 ? `${Math.max((p.total / max) * 100, p.total > 0 ? 2 : 0)}%` : '0%' }} />
            <span className={`evolution-label${i > series.length / 2 ? ' end' : ''}`}>{i % labelEvery === 0 ? label(p.key) : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Lista con barras horizontales proporcionales (categorías, cuentas, métodos). */
export function BreakdownList({ rows }: { rows: Array<Segment & { icon: string; count: number; share: number }> }) {
  return (
    <ul className="breakdown">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="breakdown-head">
            <span className="breakdown-name">
              <span aria-hidden="true">{r.icon}</span> {r.label}
            </span>
            <span className="breakdown-value">{formatCOP(r.value)}</span>
          </div>
          <div className="breakdown-track">
            <div className="breakdown-fill" style={{ width: `${r.share * 100}%`, background: r.color }} />
          </div>
          <div className="breakdown-meta">
            {Math.round(r.share * 100)}% · {r.count} {r.count === 1 ? 'gasto' : 'gastos'}
          </div>
        </li>
      ))}
    </ul>
  );
}
