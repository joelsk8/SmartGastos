import { useMemo } from 'react';
import { useApp } from '../../app/AppContext';
import { useLookups } from '../../app/useLookups';
import { formatCOP } from '../../domain/money';
import { computePeriodStats, expensesInRange, groupTotals, type GroupTotal } from '../../domain/stats';
import { BreakdownList, DonutChart, EvolutionChart } from '../components/Charts';
import { EmptyState } from '../components/Feedback';
import { PeriodSelector } from '../components/PeriodSelector';
import { Card, ScreenHeader } from '../components/ScreenHeader';

const NEUTRAL = '#0f766e';

export function AnalysisScreen() {
  const { data, range, today } = useApp();
  const lookups = useLookups();

  const { stats, byAccount, byMethod } = useMemo(() => {
    const inRange = expensesInRange(data.expenses, range);
    return {
      stats: computePeriodStats(inRange, range, today),
      byAccount: groupTotals(inRange, (e) => e.accountId),
      byMethod: groupTotals(inRange, (e) => e.paymentMethodId),
    };
  }, [data.expenses, range, today]);

  const categoryRows = stats.byCategory.map((g) => {
    const c = lookups.category(g.id);
    return { id: g.id, label: c.name, icon: c.icon, color: c.color, value: g.total, count: g.count, share: g.share };
  });

  const catalogRows = (groups: GroupTotal[], find: (id: string) => { name: string; icon: string } | undefined) =>
    groups.map((g) => {
      const item = find(g.id);
      return { id: g.id, label: item?.name ?? 'Eliminado', icon: item?.icon ?? '❔', color: NEUTRAL, value: g.total, count: g.count, share: g.share };
    });

  return (
    <div className="screen">
      <ScreenHeader title="Análisis" />
      <PeriodSelector />

      {stats.count === 0 ? (
        <EmptyState icon="📊" title="Sin gastos en este período">
          <p>Cambia el período o registra un gasto.</p>
        </EmptyState>
      ) : (
        <>
          <Card title="Distribución por categoría">
            <DonutChart segments={categoryRows} centerLabel={`${stats.count} gastos`} centerValue={formatCOP(stats.total)} />
            <BreakdownList rows={categoryRows} />
          </Card>
          <Card title="Evolución del gasto">
            <EvolutionChart series={stats.series} granularity={stats.granularity} />
            <p className="card-note">Promedio diario: {formatCOP(stats.dailyAverage)}</p>
          </Card>
          <Card title="Por cuenta">
            <BreakdownList rows={catalogRows(byAccount, lookups.account)} />
          </Card>
          <Card title="Por método de pago">
            <BreakdownList rows={catalogRows(byMethod, lookups.paymentMethod)} />
          </Card>
        </>
      )}
    </div>
  );
}
