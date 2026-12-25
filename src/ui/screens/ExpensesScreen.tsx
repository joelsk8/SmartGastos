import { useMemo, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { formatDayHeader, formatRange, isValidISODate, PERIOD_LABELS, resolvePeriod, todayISO, type PeriodPreset } from '../../domain/dates';
import { CsvExportSheet } from '../components/CsvExportSheet';
import { EMPTY_FILTER, filterExpenses, groupByDate, isFilterActive, SORT_LABELS, sortExpenses, type ExpenseFilter, type SortKey } from '../../domain/filters';
import { formatCOP } from '../../domain/money';
import { ExpenseRow } from '../components/ExpenseRow';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import type { DateRange } from '../../domain/types';

type RangeOption = 'all' | PeriodPreset;
const RANGE_OPTIONS: RangeOption[] = ['all', 'today', 'week', 'month', 'lastMonth', 'year', 'custom'];

/** Filtros iniciales desde la URL (#/gastos?categoria=…&desde=…&hasta=…), usados por Inicio y Análisis. */
function initialFromParams(params: URLSearchParams): { filter: ExpenseFilter; range: DateRange | null } {
  const desde = params.get('desde') ?? '';
  const hasta = params.get('hasta') ?? '';
  return {
    filter: { ...EMPTY_FILTER, categoryId: params.get('categoria') || null },
    range: isValidISODate(desde) && isValidISODate(hasta) ? { start: desde, end: hasta } : null,
  };
}

export function ExpensesScreen({ params }: { params: URLSearchParams }) {
  const { data, today } = useApp();
  const [initial] = useState(() => initialFromParams(params));
  const [filter, setFilter] = useState<ExpenseFilter>(initial.filter);
  const [rangeOption, setRangeOption] = useState<RangeOption>(initial.range ? 'custom' : 'all');
  const [customRange, setCustomRange] = useState<DateRange>(initial.range ?? { start: today, end: today });
  const [sort, setSort] = useState<SortKey>('date-desc');
  const [showFilters, setShowFilters] = useState(Boolean(initial.range || initial.filter.categoryId));
  const [exporting, setExporting] = useState(false);

  const effectiveFilter = useMemo<ExpenseFilter>(
    () => ({
      ...filter,
      range:
        rangeOption === 'all' ? null : rangeOption === 'custom' ? resolvePeriod({ preset: 'custom', custom: customRange }) : resolvePeriod({ preset: rangeOption }),
    }),
    [filter, rangeOption, customRange, today],
  );
  const results = useMemo(
    () => sortExpenses(filterExpenses(data.expenses, effectiveFilter, data), sort),
    [data, effectiveFilter, sort],
  );
  const total = results.reduce((sum, e) => sum + e.amount, 0);
  const byDate = sort.startsWith('date');
  const active = isFilterActive(effectiveFilter);
  const activeCount = [filter.categoryId, filter.accountId, filter.paymentMethodId, rangeOption !== 'all'].filter(Boolean).length;

  const update = (patch: Partial<ExpenseFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const clear = () => {
    setFilter(EMPTY_FILTER);
    setRangeOption('all');
  };

  return (
    <div className="screen">
      <ScreenHeader title="Gastos" />

      <div className="search-row">
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Buscar gastos"
            aria-label="Buscar gastos"
            value={filter.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
        <button
          type="button"
          className={`icon-button bordered${showFilters || activeCount ? ' active' : ''}`}
          aria-label="Filtros"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
        >
          <Icon name="filter" />
          {activeCount > 0 && <span className="badge">{activeCount}</span>}
        </button>
      </div>

      {showFilters && (
        <div className="filters card">
          <label className="field">
            <span className="field-label">Período</span>
            <select value={rangeOption} onChange={(e) => setRangeOption(e.target.value as RangeOption)}>
              {RANGE_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o === 'all' ? 'Todo' : PERIOD_LABELS[o]}
                </option>
              ))}
            </select>
          </label>
          {rangeOption === 'custom' && (
            <div className="custom-range filters-wide">
              <label>
                <span>Desde</span>
                <input type="date" value={customRange.start} onChange={(e) => e.target.value && setCustomRange((r) => ({ ...r, start: e.target.value }))} />
              </label>
              <label>
                <span>Hasta</span>
                <input type="date" value={customRange.end} onChange={(e) => e.target.value && setCustomRange((r) => ({ ...r, end: e.target.value }))} />
              </label>
            </div>
          )}
          <label className="field">
            <span className="field-label">Categoría</span>
            <select value={filter.categoryId ?? ''} onChange={(e) => update({ categoryId: e.target.value || null })}>
              <option value="">Todas</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Cuenta</span>
            <select value={filter.accountId ?? ''} onChange={(e) => update({ accountId: e.target.value || null })}>
              <option value="">Todas</option>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Método de pago</span>
            <select value={filter.paymentMethodId ?? ''} onChange={(e) => update({ paymentMethodId: e.target.value || null })}>
              <option value="">Todos</option>
              {data.paymentMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Ordenar por</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar por">
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          {active && (
            <button type="button" className="button button-secondary" onClick={clear}>
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      <div className="results-bar">
        <p className="results-summary" data-testid="results-summary" aria-live="polite">
          {results.length} {results.length === 1 ? 'gasto' : 'gastos'}
          <span className="sr-only"> · </span>
          <strong className="results-total">{formatCOP(total)}</strong>
          {effectiveFilter.range && <span className="muted">· {formatRange(effectiveFilter.range)}</span>}
        </p>
        {results.length > 0 && (
          <button type="button" className="button button-secondary button-small" onClick={() => setExporting(true)}>
            <Icon name="file" size={16} /> CSV
            <span className="sr-only"> (exportar gastos filtrados)</span>
          </button>
        )}
      </div>

      {exporting && (
        <CsvExportSheet
          expenses={results}
          scope={
            active
              ? `Gastos con los filtros actuales${effectiveFilter.range ? ` · ${formatRange(effectiveFilter.range)}` : ''}`
              : 'Todos los gastos'
          }
          fileName={`smartgastos-gastos-${effectiveFilter.range ? `${effectiveFilter.range.start}_${effectiveFilter.range.end}` : todayISO()}.csv`}
          onClose={() => setExporting(false)}
        />
      )}

      {results.length === 0 ? (
        <EmptyState icon={active ? 'searchX' : 'receipt'} title={active ? 'Sin resultados' : 'Aún no tienes gastos'}>
          {active && (
            <button type="button" className="button button-secondary" onClick={clear}>
              Limpiar filtros
            </button>
          )}
        </EmptyState>
      ) : byDate ? (
        groupByDate(results).map((g) => (
          <section key={g.date} className="day-group">
            <h2 className="day-header">
              <span>{formatDayHeader(g.date, today)}</span>
              <span>{formatCOP(g.total)}</span>
            </h2>
            <ul className="expense-list">
              {g.items.map((e) => (
                <ExpenseRow key={e.id} expense={e} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <ul className="expense-list">
          {results.map((e) => (
            <ExpenseRow key={e.id} expense={e} showDate />
          ))}
        </ul>
      )}
    </div>
  );
}
