import { useApp } from '../../app/AppContext';
import { formatRange, PERIOD_LABELS, type PeriodPreset } from '../../domain/dates';

const PRESETS: PeriodPreset[] = ['today', 'week', 'month', 'lastMonth', 'year', 'custom'];

/** Selector del período compartido por Inicio y Análisis. */
export function PeriodSelector() {
  const { period, setPeriod, range } = useApp();
  return (
    <div className="period-selector">
      <div className="chip-scroll" role="group" aria-label="Período">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`chip${period.preset === preset ? ' selected' : ''}`}
            aria-pressed={period.preset === preset}
            onClick={() => setPeriod(preset === 'custom' ? { preset, custom: period.custom ?? range } : { preset })}
          >
            {PERIOD_LABELS[preset]}
          </button>
        ))}
      </div>
      {period.preset === 'custom' ? (
        <div className="custom-range">
          <label>
            <span>Desde</span>
            <input
              type="date"
              value={range.start}
              onChange={(e) => e.target.value && setPeriod({ preset: 'custom', custom: { start: e.target.value, end: range.end } })}
            />
          </label>
          <label>
            <span>Hasta</span>
            <input
              type="date"
              value={range.end}
              onChange={(e) => e.target.value && setPeriod({ preset: 'custom', custom: { start: range.start, end: e.target.value } })}
            />
          </label>
        </div>
      ) : (
        <p className="period-range">{formatRange(range)}</p>
      )}
    </div>
  );
}
