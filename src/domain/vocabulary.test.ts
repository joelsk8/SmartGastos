import { describe, expect, it } from 'vitest';
import { seedCatalogs } from '../test/fixtures';
import { isCompleteQuickEntry } from './quickEntry';
import { SmartQuickEntryParser } from './quickEntry/parser';
import type { Catalogs, VocabularyTerm } from './types';
import { normalizeTerm, suggestVocabulary, validateVocabulary, vocabularyTarget } from './vocabulary';

const NOW = '2026-01-01T00:00:00.000Z';

/** Catálogos con la subcategoría "Merienda" agregada por el usuario. */
function catalogs(): Catalogs {
  const base = seedCatalogs();
  return {
    ...base,
    categories: base.categories.map((c) =>
      c.id === 'cat-alimentacion' ? { ...c, subcategories: [...c.subcategories, { id: 'sub-merienda', name: 'Merienda', archived: false }] } : c,
    ),
  };
}

function term(text: string, categoryId: string, subcategoryId: string | null = null, id = text): VocabularyTerm {
  return { id, term: text, normalized: normalizeTerm(text), categoryId, subcategoryId, createdAt: NOW, updatedAt: NOW };
}

const parser = new SmartQuickEntryParser();
const parse = (text: string, vocabulary: VocabularyTerm[], ctx = catalogs()) => parser.parse(text, { ...ctx, vocabulary, now: new Date(2026, 11, 23) });

describe('normalizeTerm', () => {
  it('ignora mayúsculas, tildes, signos y conectores', () => {
    expect(normalizeTerm('  Pan de Bono! ')).toBe('pan bono');
    expect(normalizeTerm('Café')).toBe('cafe');
    expect(normalizeTerm('de la')).toBe('');
  });
});

describe('validateVocabulary', () => {
  const ctx = catalogs();
  const ok = { term: 'onces', categoryId: 'cat-alimentacion', subcategoryId: 'sub-merienda' };

  it('acepta un término válido', () => {
    expect(validateVocabulary(ok, ctx, [])).toEqual({});
    expect(validateVocabulary({ ...ok, subcategoryId: null }, ctx, [])).toEqual({});
  });

  it('rechaza términos vacíos, largos, con números o reservados', () => {
    expect(validateVocabulary({ ...ok, term: ' ' }, ctx, []).term).toBeDefined();
    expect(validateVocabulary({ ...ok, term: 'de' }, ctx, []).term).toMatch(/significado/);
    expect(validateVocabulary({ ...ok, term: 'x'.repeat(41) }, ctx, []).term).toMatch(/40/);
    expect(validateVocabulary({ ...ok, term: 'combo 2' }, ctx, []).term).toMatch(/números/);
    expect(validateVocabulary({ ...ok, term: 'ayer' }, ctx, []).term).toMatch(/uso especial/);
    expect(validateVocabulary({ ...ok, term: 'uno dos tres cuatro cinco' }, ctx, []).term).toMatch(/4 palabras/);
  });

  it('evita conflictos con cuentas, métodos y términos existentes', () => {
    expect(validateVocabulary({ ...ok, term: 'Nequi' }, ctx, []).term).toMatch(/cuenta Nequi/);
    expect(validateVocabulary({ ...ok, term: 'davi' }, ctx, []).term).toMatch(/cuenta Daviplata/);
    expect(validateVocabulary({ ...ok, term: 'QR' }, ctx, []).term).toMatch(/método Pago móvil/);
    const existing = [term('Onces', 'cat-alimentacion', null, 't1')];
    expect(validateVocabulary({ ...ok, term: 'ONCES' }, ctx, existing).term).toMatch(/Ya existe “Onces” \(→ Alimentación\)/);
    // Al editar el mismo término no hay conflicto consigo mismo.
    expect(validateVocabulary({ ...ok, term: 'ONCES' }, ctx, existing, 't1')).toEqual({});
  });

  it('valida categoría y subcategoría', () => {
    expect(validateVocabulary({ ...ok, categoryId: 'nope' }, ctx, []).categoryId).toBeDefined();
    expect(validateVocabulary({ ...ok, categoryId: 'cat-transporte' }, ctx, []).subcategoryId).toMatch(/no pertenece/);
    const archived = { ...ctx, categories: ctx.categories.map((c) => (c.id === 'cat-alimentacion' ? { ...c, archived: true } : c)) };
    expect(validateVocabulary(ok, archived, []).categoryId).toMatch(/archivada/);
  });

  it('nombre legible del destino', () => {
    expect(vocabularyTarget({ categoryId: 'cat-alimentacion', subcategoryId: 'sub-merienda' }, ctx)).toBe('Alimentación › Merienda');
    expect(vocabularyTarget({ categoryId: 'cat-alimentacion', subcategoryId: null }, ctx)).toBe('Alimentación');
    expect(vocabularyTarget({ categoryId: 'x', subcategoryId: null }, ctx)).toBe('Categoría eliminada');
  });
});

describe('registro rápido con vocabulario personal', () => {
  const onces = term('onces', 'cat-alimentacion', 'sub-merienda');

  it('"12000 onces nequi" usa el término del usuario', () => {
    // Sin vocabulario personal, "onces" es Café y snacks (vocabulario incluido).
    expect(parse('12000 onces nequi', []).subcategoryId).toBe('cat-alimentacion--cafe-y-snacks');
    const result = parse('12000 onces nequi', [onces]);
    expect(result).toMatchObject({
      amount: 12000,
      categoryId: 'cat-alimentacion',
      subcategoryId: 'sub-merienda',
      accountId: 'acc-nequi',
      paymentMethodId: 'pm-pago-movil',
      description: 'Onces',
    });
    expect(isCompleteQuickEntry(result)).toBe(true);
  });

  it('tolera tildes, mayúsculas, plurales y expresiones de varias palabras', () => {
    expect(parse('8000 ONCES', [onces]).subcategoryId).toBe('sub-merienda');
    const panDeBono = term('pan de bono', 'cat-alimentacion', 'cat-alimentacion--panaderia');
    expect(parse('6000 pan de bono efectivo', [panDeBono])).toMatchObject({ subcategoryId: 'cat-alimentacion--panaderia', description: 'Pan de bono' });
  });

  it('tiene prioridad sobre el vocabulario incluido', () => {
    // "mercado" es una subcategoría de Alimentación; el usuario lo asocia a Hogar.
    expect(parse('90000 mercado', []).categoryId).toBe('cat-alimentacion');
    expect(parse('90000 mercado', [term('mercado', 'cat-hogar')])).toMatchObject({ categoryId: 'cat-hogar', subcategoryId: null });
  });

  it('si la subcategoría se archiva, usa la categoría; si la categoría se archiva, lo ignora', () => {
    const ctx = catalogs();
    const subArchived = {
      ...ctx,
      categories: ctx.categories.map((c) => ({ ...c, subcategories: c.subcategories.map((s) => (s.id === 'sub-merienda' ? { ...s, archived: true } : s)) })),
    };
    expect(parse('5000 onces', [onces], subArchived)).toMatchObject({ categoryId: 'cat-alimentacion', subcategoryId: null });
    const catArchived = { ...ctx, categories: ctx.categories.map((c) => (c.id === 'cat-alimentacion' ? { ...c, archived: true } : c)) };
    expect(parse('5000 onces', [onces], catArchived).categoryId).toBeUndefined();
  });
});

describe('suggestVocabulary (aprender de correcciones)', () => {
  const ctx = catalogs();
  const target = { categoryId: 'cat-alimentacion', subcategoryId: 'sub-merienda' };

  it('propone la palabra cuando no se reconoció la categoría', () => {
    const parsed = parse('15000 guandolo nequi', []);
    expect(parsed.categoryId).toBeUndefined();
    expect(suggestVocabulary(parsed, target, ctx, [])).toEqual({ term: 'guandolo', ...target });
  });

  it('propone cuando el usuario corrigió la subcategoría (onces → Merienda)', () => {
    expect(suggestVocabulary(parse('12000 onces nequi', []), target, ctx, [])).toEqual({ term: 'onces', ...target });
  });

  it('propone cuando el usuario cambió la categoría reconocida', () => {
    expect(suggestVocabulary(parse('90000 mercado', []), { categoryId: 'cat-hogar', subcategoryId: null }, ctx, [])).toEqual({
      term: 'mercado',
      categoryId: 'cat-hogar',
      subcategoryId: null,
    });
  });

  it('no propone nada si ya acertó, si la descripción es larga o si el término ya existe', () => {
    expect(suggestVocabulary(parse('18000 almuerzo nequi', []), { categoryId: 'cat-alimentacion', subcategoryId: 'cat-alimentacion--almuerzo' }, ctx, [])).toBeNull();
    expect(suggestVocabulary(parse('45000 cena con amigos del trabajo', []), target, ctx, [])).toBeNull();
    expect(suggestVocabulary(parse('12000 onces', []), target, ctx, [term('onces', 'cat-otros')])).toBeNull();
    expect(suggestVocabulary(parse('2 combos 30000', []), target, ctx, [])).toBeNull();
  });

  it('propone confirmar cuando la categoría se reconoció solo por aproximación', () => {
    // "almuerso" se aproximó a Almuerzo: aunque el usuario la deje igual, aprenderla la vuelve segura.
    const parsed = parse('20000 almuerso', []);
    expect(parsed.matches.find((m) => m.field === 'category')?.certain).toBe(false);
    expect(suggestVocabulary(parsed, { categoryId: 'cat-alimentacion', subcategoryId: 'cat-alimentacion--almuerzo' }, ctx, [])?.term).toBe('almuerso');
  });
});
