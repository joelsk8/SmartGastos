import { useEffect } from 'react';
import { BottomNav } from '../ui/components/BottomNav';
import { ConfirmDialog, ErrorBoundary, Toasts } from '../ui/components/Feedback';
import { ExpenseSheet } from '../ui/expense/ExpenseSheet';
import { AnalysisScreen } from '../ui/screens/AnalysisScreen';
import { BackupScreen } from '../ui/screens/BackupScreen';
import { BudgetsScreen } from '../ui/screens/BudgetsScreen';
import { CardsScreen } from '../ui/screens/CardsScreen';
import { CatalogScreen } from '../ui/screens/CatalogScreen';
import { CategoriesScreen } from '../ui/screens/CategoriesScreen';
import { ExpensesScreen } from '../ui/screens/ExpensesScreen';
import { HomeScreen } from '../ui/screens/HomeScreen';
import { IncomesScreen } from '../ui/screens/IncomesScreen';
import { MoreScreen } from '../ui/screens/MoreScreen';
import { ReceivablesScreen } from '../ui/screens/ReceivablesScreen';
import { RecurringScreen } from '../ui/screens/RecurringScreen';
import { TransfersScreen } from '../ui/screens/TransfersScreen';
import { VocabularyScreen } from '../ui/screens/VocabularyScreen';
import { useApp } from './AppContext';
import { replacePath, ROUTES, useHashRoute, type Route } from './router';

function Screen({ route }: { route: Route }) {
  switch (route.path) {
    case ROUTES.expenses:
      // La clave reinicia los filtros al llegar con otros parámetros (desde Inicio o Análisis).
      return <ExpensesScreen key={route.raw} params={route.params} />;
    case ROUTES.analysis:
      return <AnalysisScreen />;
    case ROUTES.more:
      return <MoreScreen />;
    case ROUTES.incomes:
      return <IncomesScreen params={route.params} />;
    case ROUTES.cards:
      return <CardsScreen />;
    case ROUTES.transfers:
      return <TransfersScreen params={route.params} />;
    case ROUTES.receivables:
      return <ReceivablesScreen params={route.params} />;
    case ROUTES.budgets:
      return <BudgetsScreen />;
    case ROUTES.recurring:
      return <RecurringScreen />;
    case ROUTES.vocabulary:
      return <VocabularyScreen />;
    case ROUTES.categories:
      return <CategoriesScreen />;
    case ROUTES.accounts:
      return <CatalogScreen key="accounts" kind="accounts" params={route.params} />;
    case ROUTES.paymentMethods:
      return <CatalogScreen key="paymentMethods" kind="paymentMethods" />;
    case ROUTES.backup:
      return <BackupScreen />;
    default:
      return <HomeScreen />;
  }
}

export function App() {
  const route = useHashRoute();
  const { expenseForm, openExpenseForm } = useApp();

  useEffect(() => {
    if (route.path === ROUTES.newExpense) {
      replacePath(ROUTES.home);
      openExpenseForm();
    }
  }, [route.path, openExpenseForm]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.path]);

  return (
    <div className="app">
      <main className="app-main">
        <ErrorBoundary key={route.path}>
          <Screen route={route} />
        </ErrorBoundary>
      </main>
      <BottomNav current={route.path} />
      {expenseForm && (
        <ErrorBoundary>
          <ExpenseSheet key={expenseForm.key} request={expenseForm} />
        </ErrorBoundary>
      )}
      <ConfirmDialog />
      <Toasts />
    </div>
  );
}
