import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { replacePath, ROUTES } from '../../app/router';
import { usePosition } from '../../app/useAnalysis';
import { useLookups } from '../../app/useLookups';
import type { CatalogPort } from '../../data';
import type { CatalogEntryInput } from '../../data/catalogRepository';
import { formatCOP } from '../../domain/money';
import type { Account, CatalogEntry } from '../../domain/types';
import { EntryForm, type EntryValues } from '../catalog/EntryForm';
import { WalletCard } from '../catalog/EntryRow';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { accentFor } from '../components/accent';
import { ACCOUNT_ICON_KEYS, METHOD_ICON_KEYS, type EntityIconKey } from '../components/EntityIcon';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';

export type CatalogKind = 'accounts' | 'paymentMethods';

interface KindConfig {
  title: string;
  add: string;
  newTitle: string;
  editTitle: string;
  icons: EntityIconKey[];
  /** Ícono si el valor guardado no se reconoce. */
  fallback: EntityIconKey;
}

const CONFIG: Record<CatalogKind, KindConfig> = {
  accounts: { title: 'Cuentas', add: 'Nueva', newTitle: 'Nueva cuenta', editTitle: 'Editar cuenta', icons: ACCOUNT_ICON_KEYS, fallback: 'wallet' },
  paymentMethods: {
    title: 'Métodos de pago',
    add: 'Nuevo',
    newTitle: 'Nuevo método de pago',
    editTitle: 'Editar método de pago',
    icons: METHOD_ICON_KEYS,
    fallback: 'credit-card',
  },
};

type Editing = (CatalogEntry & Partial<Account>) | 'new' | null;

/** Administración de cuentas o métodos de pago (misma lógica, distinto repositorio). */
export function CatalogScreen({ kind, params }: { kind: CatalogKind; params?: URLSearchParams }) {
  const { data, repos, refresh, notify } = useApp();
  const { run, removeOrArchive } = useCatalogActions();
  const lookups = useLookups();
  const position = usePosition();
  /** Desde Tarjetas se llega con el formulario abierto (?nueva=tarjeta o ?editar=id) y se vuelve allí al cerrar. */
  const fromCards = Boolean(params?.has('nueva') || params?.has('editar'));
  const [editing, setEditing] = useState<Editing>(() =>
    params?.has('nueva') ? 'new' : (data[kind].find((i) => i.id === params?.get('editar')) ?? null),
  );
  const close = () => {
    setEditing(null);
    if (fromCards) replacePath(ROUTES.cards);
  };
  const config = CONFIG[kind];
  const repo: CatalogPort = repos[kind];
  const items: CatalogEntry[] = data[kind];
  const active = items.filter((i) => !i.archived);
  const archived = items.filter((i) => i.archived);
  const current = editing === 'new' ? null : editing;

  /** Saldo (o deuda, en las tarjetas) tal como se muestra; `null` si no se ha indicado. */
  const moneyOf = (id: string): number | null => {
    const card = position.cards.find((c) => c.account.id === id);
    return card ? card.debt : (position.assets.find((s) => s.account.id === id)?.balance ?? null);
  };

  /** Las cuentas muestran su saldo o deuda; sin saldo indicado, el método que se elige solo al usarlas. */
  const detailOf = (item: CatalogEntry & Partial<Account>) => {
    if (kind !== 'accounts') return undefined;
    const money = moneyOf(item.id);
    if (item.kind === 'credit') return money ? (money > 0 ? `Debes ${formatCOP(money)}` : `A favor ${formatCOP(-money)}`) : 'Sin deuda';
    return money !== null ? formatCOP(money) : (lookups.paymentMethod(item.defaultPaymentMethodId ?? '')?.name ?? 'Sin método fijo');
  };

  /** Traduce el saldo del formulario al del repositorio; si no se tocó, se omite para no alterarlo. */
  const toInput = ({ money = null, ...values }: EntryValues): CatalogEntryInput => {
    if (kind !== 'accounts') return values;
    const sameKind = current !== null && current.kind === values.kind;
    if (current && sameKind && money === moneyOf(current.id)) return values;
    if (money === null) return { ...values, currentBalance: sameKind && values.kind === 'credit' ? 0 : null };
    return { ...values, currentBalance: values.kind === 'credit' ? 0 - money : money };
  };

  const renderList = (list: CatalogEntry[]) => (
    <ul className="wallet-grid">
      {list.map((item) => (
        <WalletCard
          key={item.id}
          icon={item.icon}
          fallback={config.fallback}
          name={item.name}
          detail={detailOf(item)}
          color={accentFor(item.id)}
          archived={item.archived}
          onClick={() => setEditing(item)}
        />
      ))}
    </ul>
  );

  return (
    <div className="screen">
      <ScreenHeader
        title={config.title}
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> {config.add}
          </button>
        }
      />
      {renderList(active)}
      {archived.length > 0 && (
        <section>
          <h2 className="section-title">Archivados</h2>
          {renderList(archived)}
        </section>
      )}

      {editing && (
        <Sheet
          title={current ? config.editTitle : config.newTitle}
          onClose={close}
          footer={
            <>
              {current && (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={async () => {
                      const ok = await run(() => repo.setArchived(current.id, !current.archived), current.archived ? 'Restaurado' : 'Archivado');
                      if (ok) close();
                    }}
                  >
                    <Icon name={current.archived ? 'restore' : 'archive'} size={18} /> {current.archived ? 'Restaurar' : 'Archivar'}
                  </button>
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label="Eliminar"
                    onClick={async () => {
                      const ok = await removeOrArchive({
                        name: current.name,
                        usage: () => repo.usageCount(current.id),
                        remove: () => repo.remove(current.id),
                        archive: () => repo.setArchived(current.id, true),
                      });
                      if (ok) close();
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </>
              )}
              <button type="submit" form="catalog-form" className="button button-primary button-grow">
                Guardar
              </button>
            </>
          }
        >
          <EntryForm
            id="catalog-form"
            initial={{
              name: current?.name ?? '',
              icon: current?.icon ?? config.icons[0] ?? '',
              color: '',
              defaultPaymentMethodId: current?.defaultPaymentMethodId ?? null,
              ...(kind === 'accounts' && {
                kind: current ? current.kind : params?.has('nueva') ? ('credit' as const) : ('asset' as const),
                money: current ? moneyOf(current.id) : null,
                dueDay: current?.dueDay ?? null,
              }),
            }}
            icons={config.icons}
            methodOptions={
              kind === 'accounts'
                ? data.paymentMethods
                    .filter((m) => !m.archived || m.id === current?.defaultPaymentMethodId)
                    .map((m) => ({ id: m.id, label: m.name }))
                : undefined
            }
            onSubmit={async (values) => {
              const input = toInput(values);
              if (current) await repo.update(current.id, input);
              else await repo.create(input);
              await refresh();
              notify(current ? 'Cambios guardados' : 'Creado');
              close();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
