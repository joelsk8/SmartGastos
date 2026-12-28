import { NotFoundError, ValidationError } from '../domain/errors';
import { newId } from '../domain/text';
import type { Catalogs, VocabularyInput, VocabularyTerm } from '../domain/types';
import { normalizeTerm, validateVocabulary } from '../domain/vocabulary';
import type { AppDB } from './storage';

/** Vocabulario personal del registro rápido. */
export class VocabularyRepository {
  constructor(private readonly db: AppDB) {}

  async list(): Promise<VocabularyTerm[]> {
    const all = await this.db.getAll('vocabulary');
    return all.sort((a, b) => a.normalized.localeCompare(b.normalized, 'es'));
  }

  async get(id: string): Promise<VocabularyTerm> {
    const term = await this.db.get('vocabulary', id);
    if (!term) throw new NotFoundError('Término');
    return term;
  }

  private async validate(input: VocabularyInput, selfId: string | null) {
    const tx = this.db.transaction(['categories', 'accounts', 'paymentMethods', 'vocabulary']);
    const catalogs: Catalogs = {
      categories: await tx.objectStore('categories').getAll(),
      accounts: await tx.objectStore('accounts').getAll(),
      paymentMethods: await tx.objectStore('paymentMethods').getAll(),
    };
    const existing = await tx.objectStore('vocabulary').getAll();
    await tx.done;
    const errors = validateVocabulary(input, catalogs, existing, selfId);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  async create(input: VocabularyInput): Promise<VocabularyTerm> {
    await this.validate(input, null);
    const now = new Date().toISOString();
    const term: VocabularyTerm = { id: newId(), ...pick(input), createdAt: now, updatedAt: now };
    // El índice único por clave normalizada impide duplicados aunque se guarde dos veces a la vez.
    await this.db.add('vocabulary', term);
    return term;
  }

  async update(id: string, input: VocabularyInput): Promise<VocabularyTerm> {
    const current = await this.get(id);
    await this.validate(input, id);
    const term: VocabularyTerm = { ...current, ...pick(input), updatedAt: new Date().toISOString() };
    await this.db.put('vocabulary', term);
    return term;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.delete('vocabulary', id);
  }
}

function pick(input: VocabularyInput): Pick<VocabularyTerm, 'term' | 'normalized' | 'categoryId' | 'subcategoryId'> {
  const term = input.term.trim().replace(/\s+/g, ' ');
  return { term, normalized: normalizeTerm(term), categoryId: input.categoryId, subcategoryId: input.subcategoryId || null };
}
