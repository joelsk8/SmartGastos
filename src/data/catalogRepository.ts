import { DomainError, InUseError, NotFoundError, ValidationError } from '../domain/errors';
import { newId } from '../domain/text';
import type { Account, CatalogEntry, ID, PaymentMethod } from '../domain/types';
import { validateCatalogName } from '../domain/validation';
import type { AppDB } from './db';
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

  /** Campos propios de cada catálogo (las cuentas tienen método por defecto). */
  private async extraFields(input: CatalogEntryInput): Promise<Partial<Account>> {
    if (this.store !== 'accounts') return {};
    const methodId = input.defaultPaymentMethodId ?? null;
    if (methodId && !(await this.db.get('paymentMethods', methodId))) {
      throw new ValidationError({ defaultPaymentMethodId: 'El método de pago no existe' });
    }
    return { defaultPaymentMethodId: methodId };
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
    const item = { ...base, ...(await this.extraFields(input)) } as CatalogValue[S];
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
      ...(await this.extraFields(input)),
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

  /** Gastos y gastos recurrentes que lo usan. */
  async usageCount(id: string): Promise<number> {
    const [expenses, recurring] = await Promise.all([this.db.countFromIndex('expenses', this.usageIndex, id), this.db.getAll('recurring')]);
    return expenses + countRecurringUsage(recurring, USAGE_FIELD[this.store as CatalogStoreName], id);
  }

  /**
   * Elimina definitivamente; solo si ningún gasto ni recurrente lo usa. Al eliminar un
   * método de pago, las cuentas que lo tenían por defecto quedan sin método.
   */
  async remove(id: string): Promise<void> {
    const tx = this.db.transaction([this.store, 'expenses', 'accounts', 'recurring'], 'readwrite');
    const usage =
      (await tx.objectStore('expenses').index(this.usageIndex).count(id)) +
      countRecurringUsage(await tx.objectStore('recurring').getAll(), USAGE_FIELD[this.store as CatalogStoreName], id);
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
