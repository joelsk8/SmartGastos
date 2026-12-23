import { useEffect } from 'react';
import { BottomNav } from '../ui/components/BottomNav';
import { ConfirmDialog, Toasts } from '../ui/components/Feedback';
import { ExpenseSheet } from '../ui/expense/ExpenseSheet';
import { AnalysisScreen } from '../ui/screens/AnalysisScreen';
import { BackupScreen } from '../ui/screens/BackupScreen';
import { CatalogScreen } from '../ui/screens/CatalogScreen';
import { CategoriesScreen } from '../ui/screens/CategoriesScreen';
import { ExpensesScreen } from '../ui/screens/ExpensesScreen';
import { HomeScreen } from '../ui/screens/HomeScreen';
import { MoreScreen } from '../ui/screens/MoreScreen';
import { useApp } from './AppContext';
import { replacePath, ROUTES, useHashPath } from './router';

function Screen({ path }: { path: string }) {
  switch (path) {
    case ROUTES.expenses:
      return <ExpensesScreen />;
    case ROUTES.analysis:
      return <AnalysisScreen />;
    case ROUTES.more:
      return <MoreScreen />;
    case ROUTES.categories:
      return <CategoriesScreen />;
    case ROUTES.accounts:
      return <CatalogScreen key="accounts" kind="accounts" />;
    case ROUTES.paymentMethods:
      return <CatalogScreen key="paymentMethods" kind="paymentMethods" />;
    case ROUTES.backup:
      return <BackupScreen />;
    default:
      return <HomeScreen />;
  }
}

export function App() {
  const path = useHashPath();
  const { expenseForm, openExpenseForm } = useApp();

  useEffect(() => {
    if (path === ROUTES.newExpense) {
      replacePath(ROUTES.home);
      openExpenseForm();
    }
  }, [path, openExpenseForm]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  return (
    <div className="app">
      <main className="app-main">
        <Screen path={path} />
      </main>
      <BottomNav current={path} />
      {expenseForm && <ExpenseSheet key={expenseForm.key} request={expenseForm} />}
      <ConfirmDialog />
      <Toasts />
    </div>
  );
}
