import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { useLookups } from '../../app/useLookups';
import type { CatalogRepository } from '../../data/catalogRepository';
import type { CatalogEntry } from '../../domain/types';
import { EntryForm } from '../catalog/EntryForm';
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

type Editing = (CatalogEntry & { defaultPaymentMethodId?: string | null }) | 'new' | null;

/** Administración de cuentas o métodos de pago (misma lógica, distinto repositorio). */
export function CatalogScreen({ kind }: { kind: CatalogKind }) {
  const { data, repos, refresh, notify } = useApp();
  const { run, removeOrArchive } = useCatalogActions();
  const lookups = useLookups();
  const [editing, setEditing] = useState<Editing>(null);
  const config = CONFIG[kind];
  const repo: CatalogRepository = repos[kind];
  const items: CatalogEntry[] = data[kind];
  const active = items.filter((i) => !i.archived);
  const archived = items.filter((i) => i.archived);
  const current = editing === 'new' ? null : editing;

  /** Las cuentas muestran el método que se elige solo al usarlas. */
  const detailOf = (item: CatalogEntry & { defaultPaymentMethodId?: string | null }) =>
    kind === 'accounts' ? (lookups.paymentMethod(item.defaultPaymentMethodId ?? '')?.name ?? 'Sin método fijo') : undefined;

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
          onClose={() => setEditing(null)}
          footer={
            <>
              {current && (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={async () => {
                      const ok = await run(() => repo.setArchived(current.id, !current.archived), current.archived ? 'Restaurado' : 'Archivado');
                      if (ok) setEditing(null);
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
                      if (ok) setEditing(null);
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
              if (current) await repo.update(current.id, values);
              else await repo.create(values);
              await refresh();
              notify(current ? 'Cambios guardados' : 'Creado');
              setEditing(null);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
