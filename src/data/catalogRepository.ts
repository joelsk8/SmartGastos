import { DomainError, InUseError, NotFoundError, ValidationError } from '../domain/errors';
import { buildFlows, initialBalanceFor } from '../domain/ledger';
import { isValidDueDay } from '../domain/moneyRecords';
import { newId } from '../domain/text';
import type { Account, AccountKind, CatalogEntry, ID, PaymentMethod } from '../domain/types';
import { validateCatalogName } from '../domain/validation';
import type { AppDB } from './storage';
import { countAccountUsage, loadMoneyRecords, MONEY_STORES, readMoneyRecords } from './moneyRecords';
import { abortWith } from './tx';
import { countRecurringUsage } from './usage';

export type CatalogStoreName = 'accounts' | 'paymentMethods';

interface CatalogValue {
  accounts: Account;
  paymentMethods: PaymentMethod;
}

const USAGE_INDEX = {
  accounts: 'by-account',
  paymentMethods: 'by-payment-method',
} as const;

const USAGE_FIELD = {
  accounts: 'accountId',
  paymentMethods: 'paymentMethodId',
} as const;

const ENTITY_LABEL: Record<CatalogStoreName, string> = {
  accounts: 'Cuenta',
  paymentMethods: 'Método de pago',
};

export interface CatalogEntryInput {
  name: string;
  icon: string;
  /** Solo para cuentas. */
  defaultPaymentMethodId?: ID | null;
  /** Solo para cuentas; si se omite, no cambia (en una cuenta nueva, banco). */
  kind?: AccountKind;
  /** Solo para cuentas: saldo actual (negativo = deuda). `null` = sin indicar; si se omite, no cambia. */
  currentBalance?: number | null;
  /** Solo para tarjetas: día del mes en que vence el pago. */
  dueDay?: number | null;
}

export function sortCatalog<T extends { order: number; name: string }>(items: T[]): T[] {
  return items.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'));
}

/** Repositorio para catálogos simples: cuentas y métodos de pago. */
export class CatalogRepository<S extends CatalogStoreName = CatalogStoreName> {
  constructor(
    private readonly db: AppDB,
    private readonly store: S,
  ) {}

  async list(): Promise<CatalogValue[S][]> {
    return sortCatalog((await this.db.getAll(this.store)) as CatalogValue[S][]);
  }

  async get(id: string): Promise<CatalogValue[S]> {
    const item = (await this.db.get(this.store, id)) as CatalogValue[S] | undefined;
    if (!item) throw new NotFoundError(ENTITY_LABEL[this.store]);
    return item;
  }

  /** Campos propios de cada catálogo: las cuentas tienen método por defecto, tipo, saldo y día de pago. */
  private async extraFields(input: CatalogEntryInput, id: ID, current: Account | null): Promise<Partial<Account>> {
    if (this.store !== 'accounts') return {};
    const methodId = input.defaultPaymentMethodId ?? null;
    if (methodId && !(await this.db.get('paymentMethods', methodId))) {
      throw new ValidationError({ defaultPaymentMethodId: 'El método de pago no existe' });
    }
    const kind = input.kind ?? current?.kind ?? 'bank';
    const dueDay = kind === 'credit' ? (input.dueDay === undefined ? (current?.dueDay ?? null) : input.dueDay) : null;
    if (!isValidDueDay(dueDay)) throw new ValidationError({ dueDay: 'Elige un día entre 1 y 31' });

    const records = await loadMoneyRecords(this.db);
    // Entre efectivo, banco y billetera el saldo no cambia de sentido; hacia o desde tarjeta, sí.
    const kindChanged = current !== null && (current.kind === 'credit') !== (kind === 'credit');
    if (kindChanged) {
      const usage = countAccountUsage(records, id);
      if (kind === 'credit' ? usage.asAsset > 0 : usage.asCard > 0) {
        throw new ValidationError({ kind: 'No se puede cambiar el tipo: la cuenta ya tiene ingresos, pagos, cobros o transferencias' });
      }
    }
    // El signo del saldo depende del tipo: al cambiarlo, el saldo anterior deja de tener sentido.
    let initialBalance = kindChanged ? null : (current?.initialBalance ?? null);
    if (input.currentBalance !== undefined) {
      initialBalance = input.currentBalance === null ? null : initialBalanceFor(id, input.currentBalance, buildFlows(records));
    }
    return { defaultPaymentMethodId: methodId, kind, dueDay, initialBalance };
  }

  async create(input: CatalogEntryInput): Promise<CatalogValue[S]> {
    const all = await this.list();
    const error = validateCatalogName(input.name, all);
    if (error) throw new ValidationError({ name: error });
    const now = new Date().toISOString();
    const base: CatalogEntry = {
      id: newId(),
      name: input.name.trim(),
      icon: input.icon.trim(),
      archived: false,
      order: all.reduce((max, i) => Math.max(max, i.order), -1) + 1,
      createdAt: now,
      updatedAt: now,
    };
    const item = { ...base, ...(await this.extraFields(input, base.id, null)) } as CatalogValue[S];
    await this.db.add(this.store, item);
    return item;
  }

  async update(id: string, input: CatalogEntryInput): Promise<CatalogValue[S]> {
    const all = await this.list();
    const current = all.find((i) => i.id === id);
    if (!current) throw new NotFoundError(ENTITY_LABEL[this.store]);
    const error = validateCatalogName(input.name, all, id);
    if (error) throw new ValidationError({ name: error });
    const item = {
      ...current,
      name: input.name.trim(),
      icon: input.icon.trim(),
      ...(await this.extraFields(input, id, this.store === 'accounts' ? (current as Account) : null)),
      updatedAt: new Date().toISOString(),
    } as CatalogValue[S];
    await this.db.put(this.store, item);
    return item;
  }

  async setArchived(id: string, archived: boolean): Promise<CatalogValue[S]> {
    const all = await this.list();
    const current = all.find((i) => i.id === id);
    if (!current) throw new NotFoundError(ENTITY_LABEL[this.store]);
    if (archived && all.filter((i) => !i.archived && i.id !== id).length === 0) {
      throw new DomainError('Debe quedar al menos un elemento activo');
    }
    const item = { ...current, archived, updatedAt: new Date().toISOString() };
    await this.db.put(this.store, item);
    return item;
  }

  private get usageIndex(): 'by-account' | 'by-payment-method' {
    return USAGE_INDEX[this.store as CatalogStoreName];
  }

  /** Gastos, recurrentes y (en cuentas) ingresos, pagos, cobros y transferencias que lo usan. */
  async usageCount(id: string): Promise<number> {
    const [expenses, recurring] = await Promise.all([this.db.countFromIndex('expenses', this.usageIndex, id), this.db.getAll('recurring')]);
    const own = expenses + countRecurringUsage(recurring, USAGE_FIELD[this.store as CatalogStoreName], id);
    if (this.store !== 'accounts') return own;
    const { asAsset, asCard } = countAccountUsage(await loadMoneyRecords(this.db), id);
    return own + asAsset + asCard;
  }

  /**
   * Elimina definitivamente; solo si ningún registro lo usa. Al eliminar un
   * método de pago, las cuentas que lo tenían por defecto quedan sin método.
   */
  async remove(id: string): Promise<void> {
    const tx = this.db.transaction([this.store, ...MONEY_STORES, 'accounts', 'recurring'] as const, 'readwrite');
    let usage =
      (await tx.objectStore('expenses').index(this.usageIndex).count(id)) +
      countRecurringUsage(await tx.objectStore('recurring').getAll(), USAGE_FIELD[this.store as CatalogStoreName], id);
    if (this.store === 'accounts') {
      const { asAsset, asCard } = countAccountUsage(await readMoneyRecords(tx), id);
      usage += asAsset + asCard;
    }
    if (usage > 0) return abortWith(tx, new InUseError(usage));
    const store = tx.objectStore(this.store);
    const all = await store.getAll();
    if (!all.some((i) => i.id === id)) return abortWith(tx, new NotFoundError(ENTITY_LABEL[this.store]));
    if (all.filter((i) => !i.archived && i.id !== id).length === 0) {
      return abortWith(tx, new DomainError('Debe quedar al menos un elemento activo'));
    }
    await store.delete(id);
    if (this.store === 'paymentMethods') {
      const accounts = tx.objectStore('accounts');
      for (const account of await accounts.getAll()) {
        if (account.defaultPaymentMethodId === id) await accounts.put({ ...account, defaultPaymentMethodId: null });
      }
    }
    await tx.done;
  }
}
