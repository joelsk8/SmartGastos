import { useEffect, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { usePosition } from '../../app/useAnalysis';
import { Icon, type IconName } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Guarda el evento de instalación aunque llegue antes de abrir esta pantalla. */
let deferredPrompt: InstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event as InstallPromptEvent;
});

const LINKS: Array<{ path: string; label: string; icon: IconName; detail: (counts: Record<string, number>) => string }> = [
  { path: ROUTES.budgets, label: 'Presupuestos', icon: 'target', detail: (c) => (c.budgets ? `${c.budgets} activos` : 'Define límites de gasto') },
  {
    path: ROUTES.recurring,
    label: 'Gastos recurrentes',
    icon: 'repeat',
    detail: (c) => (c.recurring ? `${c.recurring} activos` : 'Arriendo, servicios, suscripciones'),
  },
  { path: ROUTES.incomes, label: 'Ingresos', icon: 'arrowDown', detail: (c) => (c.incomes ? `${c.incomes} ${c.incomes === 1 ? 'registrado' : 'registrados'}` : 'Sueldo, ventas y otros ingresos') },
  {
    path: ROUTES.transfers,
    label: 'Transferencias',
    icon: 'transfer',
    detail: (c) => (c.transfers ? `${c.transfers} ${c.transfers === 1 ? 'registrada' : 'registradas'}` : 'Mueve dinero entre tus cuentas'),
  },
  { path: ROUTES.cards, label: 'Tarjetas y deudas', icon: 'card', detail: (c) => (c.cards ? `${c.cards} ${c.cards === 1 ? 'activa' : 'activas'}` : 'Deuda, pagos y vencimientos') },
  {
    path: ROUTES.receivables,
    label: 'Por cobrar',
    icon: 'handCoins',
    detail: (c) => (c.receivables ? `${c.receivables} ${c.receivables === 1 ? 'pendiente' : 'pendientes'}` : 'Dinero que te deben'),
  },
  {
    path: ROUTES.vocabulary,
    label: 'Vocabulario',
    icon: 'book',
    detail: (c) => (c.vocabulary ? `${c.vocabulary} palabras propias` : 'Enseña tus palabras al registro rápido'),
  },
  { path: ROUTES.categories, label: 'Categorías', icon: 'tag', detail: (c) => `${c.categories} activas` },
  { path: ROUTES.accounts, label: 'Cuentas', icon: 'wallet', detail: (c) => `${c.accounts} activas` },
  { path: ROUTES.paymentMethods, label: 'Métodos de pago', icon: 'card', detail: (c) => `${c.paymentMethods} activos` },
  { path: ROUTES.backup, label: 'Respaldo de datos', icon: 'database', detail: () => 'Exportar o importar JSON · CSV' },
];

export function MoreScreen() {
  const { data } = useApp();
  const position = usePosition();
  const [canInstall, setCanInstall] = useState(Boolean(deferredPrompt));

  useEffect(() => {
    const onPrompt = () => setCanInstall(true);
    const onInstalled = () => setCanInstall(false);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const counts = {
    budgets: data.budgets.filter((b) => b.active).length,
    recurring: data.recurring.filter((r) => r.active).length,
    incomes: data.incomes.length,
    transfers: data.transfers.length,
    cards: position.cards.filter((c) => !c.account.archived).length,
    receivables: position.receivables.filter((r) => r.state !== 'collected').length,
    vocabulary: data.vocabulary.length,
    categories: data.categories.filter((c) => !c.archived).length,
    accounts: data.accounts.filter((a) => !a.archived).length,
    paymentMethods: data.paymentMethods.filter((m) => !m.archived).length,
  };

  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    setCanInstall(false);
  };

  return (
    <div className="screen">
      <ScreenHeader title="Más" />
      <div className="more-tiles">
        {LINKS.slice(0, 2).map((link, i) => (
          <a key={link.path} href={`#${link.path}`} className={`more-tile ${i === 0 ? 'tone-mint' : 'tone-lilac'}`}>
            <span className="disc" aria-hidden="true">
              <Icon name={link.icon} />
            </span>
            <span className="entry-main">
              <span className="entry-name">{link.label}</span>
              <span className="entry-detail">{link.detail(counts)}</span>
            </span>
          </a>
        ))}
      </div>
      <nav aria-label="Administrar">
        <ul className="entry-list">
          {LINKS.slice(2).map((link) => (
            <li key={link.path}>
              <a href={`#${link.path}`} className="entry-row">
                <span className="disc entry-icon" aria-hidden="true">
                  <Icon name={link.icon} />
                </span>
                <span className="entry-main">
                  <span className="entry-name">{link.label}</span>
                  <span className="entry-detail">{link.detail(counts)}</span>
                </span>
                <Icon name="chevronRight" size={18} className="entry-chevron" />
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {canInstall && (
        <button type="button" className="button button-primary button-block" onClick={install}>
          <Icon name="download" size={18} /> Instalar SmartGastos
        </button>
      )}

      <p className="about">
        SmartGastos v{__APP_VERSION__} · Tus datos se guardan solo en este dispositivo y funcionan sin conexión.
        Haz respaldos periódicos.
      </p>
    </div>
  );
}
