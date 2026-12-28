import { DomainError, InUseError, NotFoundError, ValidationError } from '../domain/errors';
import { newId } from '../domain/text';
import type { Category, Subcategory } from '../domain/types';
import { isValidColor, validateCatalogName } from '../domain/validation';
import { sortCatalog } from './catalogRepository';
import type { AppDB } from './storage';
import { abortWith } from './tx';
import { countRecurringUsage } from './usage';

export interface CategoryInput {
  name: string;
  icon: string;
  color: string;
}

export class CategoryRepository {
  constructor(private readonly db: AppDB) {}

  async list(): Promise<Category[]> {
    return sortCatalog(await this.db.getAll('categories'));
  }

  async get(id: string): Promise<Category> {
    const item = await this.db.get('categories', id);
    if (!item) throw new NotFoundError('Categoría');
    return item;
  }

  private validate(input: CategoryInput, all: Category[], selfId: string | null) {
    const errors: Record<string, string> = {};
    const nameError = validateCatalogName(input.name, all, selfId);
    if (nameError) errors.name = nameError;
    if (!isValidColor(input.color)) errors.color = 'Color inválido';
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(input: CategoryInput): Promise<Category> {
    const all = await this.list();
    this.validate(input, all, null);
    const now = new Date().toISOString();
    const item: Category = {
      id: newId(),
      name: input.name.trim(),
      icon: input.icon.trim(),
      color: input.color.toLowerCase(),
      archived: false,
      order: all.reduce((max, c) => Math.max(max, c.order), -1) + 1,
      subcategories: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.db.add('categories', item);
    return item;
  }

  async update(id: string, input: CategoryInput): Promise<Category> {
    const all = await this.list();
    const current = all.find((c) => c.id === id);
    if (!current) throw new NotFoundError('Categoría');
    this.validate(input, all, id);
    return this.save({ ...current, name: input.name.trim(), icon: input.icon.trim(), color: input.color.toLowerCase() });
  }

  async setArchived(id: string, archived: boolean): Promise<Category> {
    const all = await this.list();
    const current = all.find((c) => c.id === id);
    if (!current) throw new NotFoundError('Categoría');
    if (archived && !all.some((c) => !c.archived && c.id !== id)) {
      throw new DomainError('Debe quedar al menos una categoría activa');
    }
    return this.save({ ...current, archived });
  }

  /** Gastos y gastos recurrentes que la usan. */
  async usageCount(id: string): Promise<number> {
    const [expenses, recurring] = await Promise.all([this.db.countFromIndex('expenses', 'by-category', id), this.db.getAll('recurring')]);
    return expenses + countRecurringUsage(recurring, 'categoryId', id);
  }

  /** Elimina la categoría (si no tiene gastos ni recurrentes) junto con sus presupuestos y términos del vocabulario. */
  async remove(id: string): Promise<void> {
    const tx = this.db.transaction(['categories', 'expenses', 'budgets', 'recurring', 'vocabulary'], 'readwrite');
    const usage =
      (await tx.objectStore('expenses').index('by-category').count(id)) +
      countRecurringUsage(await tx.objectStore('recurring').getAll(), 'categoryId', id);
    if (usage > 0) return abortWith(tx, new InUseError(usage));
    const all = await tx.objectStore('categories').getAll();
    if (!all.some((c) => c.id === id)) return abortWith(tx, new NotFoundError('Categoría'));
    if (!all.some((c) => !c.archived && c.id !== id)) {
      return abortWith(tx, new DomainError('Debe quedar al menos una categoría activa'));
    }
    await tx.objectStore('categories').delete(id);
    const budgets = tx.objectStore('budgets');
    for (const key of await budgets.index('by-category').getAllKeys(id)) await budgets.delete(key);
    const vocabulary = tx.objectStore('vocabulary');
    for (const key of await vocabulary.index('by-category').getAllKeys(id)) await vocabulary.delete(key);
    await tx.done;
  }

  // ---- Subcategorías (embebidas en la categoría) ----

  async addSubcategory(categoryId: string, name: string): Promise<Subcategory> {
    const category = await this.get(categoryId);
    const error = validateCatalogName(name, category.subcategories);
    if (error) throw new ValidationError({ name: error });
    const sub: Subcategory = { id: newId(), name: name.trim(), archived: false };
    await this.save({ ...category, subcategories: [...category.subcategories, sub] });
    return sub;
  }

  async renameSubcategory(categoryId: string, subId: string, name: string): Promise<void> {
    const category = await this.get(categoryId);
    this.findSub(category, subId);
    const error = validateCatalogName(name, category.subcategories, subId);
    if (error) throw new ValidationError({ name: error });
    await this.save({
      ...category,
      subcategories: category.subcategories.map((s) => (s.id === subId ? { ...s, name: name.trim() } : s)),
    });
  }

  async setSubcategoryArchived(categoryId: string, subId: string, archived: boolean): Promise<void> {
    const category = await this.get(categoryId);
    this.findSub(category, subId);
    await this.save({
      ...category,
      subcategories: category.subcategories.map((s) => (s.id === subId ? { ...s, archived } : s)),
    });
  }

  async subcategoryUsageCount(subId: string): Promise<number> {
    const [expenses, recurring] = await Promise.all([this.db.countFromIndex('expenses', 'by-subcategory', subId), this.db.getAll('recurring')]);
    return expenses + countRecurringUsage(recurring, 'subcategoryId', subId);
  }

  async removeSubcategory(categoryId: string, subId: string): Promise<void> {
    const tx = this.db.transaction(['categories', 'expenses', 'recurring', 'vocabulary'], 'readwrite');
    const usage =
      (await tx.objectStore('expenses').index('by-subcategory').count(subId)) +
      countRecurringUsage(await tx.objectStore('recurring').getAll(), 'subcategoryId', subId);
    if (usage > 0) return abortWith(tx, new InUseError(usage));
    const category = await tx.objectStore('categories').get(categoryId);
    if (!category || !category.subcategories.some((s) => s.id === subId)) {
      return abortWith(tx, new NotFoundError('Subcategoría'));
    }
    await tx.objectStore('categories').put({
      ...category,
      subcategories: category.subcategories.filter((s) => s.id !== subId),
      updatedAt: new Date().toISOString(),
    });
    // Los términos que apuntaban a la subcategoría quedan asociados solo a la categoría.
    const vocabulary = tx.objectStore('vocabulary');
    for (const term of await vocabulary.index('by-category').getAll(categoryId)) {
      if (term.subcategoryId === subId) await vocabulary.put({ ...term, subcategoryId: null, updatedAt: new Date().toISOString() });
    }
    await tx.done;
  }

  private findSub(category: Category, subId: string): Subcategory {
    const sub = category.subcategories.find((s) => s.id === subId);
    if (!sub) throw new NotFoundError('Subcategoría');
    return sub;
  }

  private async save(category: Category): Promise<Category> {
    const item = { ...category, updatedAt: new Date().toISOString() };
    await this.db.put('categories', item);
    return item;
  }
}
