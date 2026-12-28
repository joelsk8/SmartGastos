import { ROUTES } from '../../app/router';
import { useSmartSummary } from '../../app/useAnalysis';
import type { Insight, InsightTarget } from '../../domain/insights';
import type { PeriodAnalysis } from '../../domain/stats';
import { Icon, type IconName } from '../components/Icon';
import { Card } from '../components/ScreenHeader';

const TARGET: Record<InsightTarget, { route: string; icon: IconName }> = {
  expenses: { route: ROUTES.expenses, icon: 'receipt' },
  analysis: { route: ROUTES.analysis, icon: 'trending' },
  budgets: { route: ROUTES.budgets, icon: 'target' },
  incomes: { route: ROUTES.incomes, icon: 'arrowDown' },
  cards: { route: ROUTES.cards, icon: 'card' },
  receivables: { route: ROUTES.receivables, icon: 'handCoins' },
  accounts: { route: ROUTES.accounts, icon: 'wallet' },
};

/** SmartResumen: avisos importantes y frases calculadas en el dispositivo con los datos del usuario. */
export function SmartSummary({ analysis, income }: { analysis: PeriodAnalysis; income: number }) {
  const { alerts, insights } = useSmartSummary(analysis, income);
  if (alerts.length + insights.length === 0) return null;
  const row = (item: Insight, icon: IconName, className: string) => (
    <li key={item.id}>
      <a href={`#${TARGET[item.target].route}`} className={`insight ${className}`}>
        <Icon name={icon} size={18} />
        <span>{item.text}</span>
      </a>
    </li>
  );
  return (
    <Card title="SmartResumen">
      <ul className="insights" data-testid="smart-summary">
        {alerts.map((a) => row(a, 'alert', `alert-${a.tone}`))}
        {insights.map((i) => row(i, TARGET[i.target].icon, `tone-${i.tone}`))}
      </ul>
    </Card>
  );
}
