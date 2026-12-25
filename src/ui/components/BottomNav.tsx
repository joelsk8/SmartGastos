import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { Icon, type IconName } from './Icon';

const TABS: Array<{ path: string; label: string; icon: IconName }> = [
  { path: ROUTES.home, label: 'Inicio', icon: 'home' },
  { path: ROUTES.expenses, label: 'Gastos', icon: 'list' },
  { path: ROUTES.analysis, label: 'Análisis', icon: 'chart' },
  { path: ROUTES.more, label: 'Más', icon: 'more' },
];

function isActive(current: string, tab: string) {
  return tab === ROUTES.home ? current === ROUTES.home : current === tab || current.startsWith(`${tab}/`);
}

function Tab({ path, label, icon, current }: (typeof TABS)[number] & { current: string }) {
  const active = isActive(current, path);
  return (
    <a href={`#${path}`} className={`nav-tab${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
      <span className="nav-icon">
        <Icon name={icon} />
      </span>
      <span>{label}</span>
    </a>
  );
}

export function BottomNav({ current }: { current: string }) {
  const { openExpenseForm } = useApp();
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      <div className="nav-brand" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} width="38" height="38" alt="" />
        SmartGastos
      </div>
      {TABS.slice(0, 2).map((t) => (
        <Tab key={t.path} {...t} current={current} />
      ))}
      <button type="button" className="fab" aria-label="Agregar gasto" onClick={() => openExpenseForm()}>
        <Icon name="plus" size={30} />
        <span className="fab-label">Agregar gasto</span>
      </button>
      {TABS.slice(2).map((t) => (
        <Tab key={t.path} {...t} current={current} />
      ))}
    </nav>
  );
}
