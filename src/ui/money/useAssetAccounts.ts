import { useApp } from '../../app/AppContext';
import { usePosition } from '../../app/useAnalysis';
import { formatCOP } from '../../domain/money';
import type { ID } from '../../domain/types';

/** Cuentas con dinero propio para los selectores, con su saldo si se conoce. */
export function useAssetAccounts(selected: ID | null = null) {
  const { data } = useApp();
  const { assets } = usePosition();
  const visible = assets.filter(({ account }) => !account.archived || account.id === selected);
  const active = visible.filter(({ account }) => !account.archived);
  // Se propone la última cuenta usada; si fue una tarjeta, una con saldo conocido.
  const preferred =
    active.find(({ account }) => account.id === data.lastUsed.accountId) ?? active.find(({ balance }) => balance !== null) ?? active[0];
  return {
    options: visible.map(({ account, balance }) => ({
      id: account.id,
      label: balance === null ? account.name : `${account.name} · ${formatCOP(balance)}`,
    })),
    defaultId: preferred?.account.id ?? '',
    balanceOf: (id: ID) => assets.find((s) => s.account.id === id)?.balance ?? null,
  };
}
