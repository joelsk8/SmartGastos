import { DomainError, InUseError, NotFoundError, ValidationError } from '../domain/errors';
import { newId } from '../domain/text';
import type { CatalogEntry } from '../domain/types';
import { validateCatalogName } from '../domain/validation';
import type { AppDB } from './db';
import { abortWith } from './tx';

export type CatalogStoreName = 'accounts' | 'paymentMethods';

const USAGE_INDEX = {
  accounts: 'by-account',
  paymentMethods: 'by-payment-method',
} as const;

const ENTITY_LABEL: Record<CatalogStoreName, string> = {
  accounts: 'Cuenta',
  paymentMethods: 'Método de pago',
};

export interface CatalogEntryInput {
  name: string;
  icon: string;
}

export function sortCatalog<T extends { order: number; name: string }>(items: T[]): T[] {
  return items.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'));
}

/** Repositorio para catálogos simples: cuentas y métodos de pago. */
export class CatalogRepository {
  constructor(
    private readonly db: AppDB,
    private readonly store: CatalogStoreName,
  ) {}

  async list(): Promise<CatalogEntry[]> {
    return sortCatalog(await this.db.getAll(this.store));
  }

  async get(id: string): Promise<CatalogEntry> {
    const item = await this.db.get(this.store, id);
    if (!item) throw new NotFoundError(ENTITY_LABEL[this.store]);
    return item;
  }

  async create(input: CatalogEntryInput): Promise<CatalogEntry> {
    const all = await this.list();
    const error = validateCatalogName(input.name, all);
    if (error) throw new ValidationError({ name: error });
    const now = new Date().toISOString();
    const item: CatalogEntry = {
      id: newId(),
      name: input.name.trim(),
      icon: input.icon.trim(),
      archived: false,
      order: all.reduce((max, i) => Math.max(max, i.order), -1) + 1,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.add(this.store, item);
    return item;
  }

  async update(id: string, input: CatalogEntryInput): Promise<CatalogEntry> {
    const all = await this.list();
    const current = all.find((i) => i.id === id);
    if (!current) throw new NotFoundError(ENTITY_LABEL[this.store]);
    const error = validateCatalogName(input.name, all, id);
    if (error) throw new ValidationError({ name: error });
    const item = { ...current, name: input.name.trim(), icon: input.icon.trim(), updatedAt: new Date().toISOString() };
    await this.db.put(this.store, item);
    return item;
  }

  async setArchived(id: string, archived: boolean): Promise<CatalogEntry> {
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

  usageCount(id: string): Promise<number> {
    return this.db.countFromIndex('expenses', USAGE_INDEX[this.store], id);
  }

  /** Elimina definitivamente; solo si ningún gasto lo usa. */
  async remove(id: string): Promise<void> {
    const tx = this.db.transaction([this.store, 'expenses'], 'readwrite');
    const usage = await tx.objectStore('expenses').index(USAGE_INDEX[this.store]).count(id);
    if (usage > 0) return abortWith(tx, new InUseError(usage));
    const store = tx.objectStore(this.store);
    const all = await store.getAll();
    if (!all.some((i) => i.id === id)) return abortWith(tx, new NotFoundError(ENTITY_LABEL[this.store]));
    if (all.filter((i) => !i.archived && i.id !== id).length === 0) {
      return abortWith(tx, new DomainError('Debe quedar al menos un elemento activo'));
    }
    await store.delete(id);
    await tx.done;
  }
}
