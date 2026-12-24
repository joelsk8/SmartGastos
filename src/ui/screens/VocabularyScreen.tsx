import { useId, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import { useLookups } from '../../app/useLookups';
import { errorMessage, ValidationError, type FieldErrors } from '../../domain/errors';
import { quickEntryParser } from '../../domain/quickEntry';
import type { VocabularyTerm } from '../../domain/types';
import { normalizeTerm, VOCABULARY_LIMITS, vocabularyTarget } from '../../domain/vocabulary';
import { EntityIcon } from '../components/EntityIcon';
import { EmptyState } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';

type Editing = VocabularyTerm | 'new' | null;

export function VocabularyScreen() {
  const { data } = useApp();
  const lookups = useLookups();
  const [editing, setEditing] = useState<Editing>(null);
  const [query, setQuery] = useState('');
  const key = normalizeTerm(query);
  const terms = key ? data.vocabulary.filter((t) => t.normalized.includes(key)) : data.vocabulary;

  return (
    <div className="screen">
      <ScreenHeader
        title="Vocabulario"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nuevo
          </button>
        }
      />
      <p className="screen-intro">
        Enseña tus propias palabras al registro rápido. Por ejemplo, “onces” → Alimentación: después “12000 onces nequi” se reconoce
        solo. Tus palabras tienen prioridad sobre las incluidas.
      </p>

      {data.vocabulary.length === 0 ? (
        <Card>
          <EmptyState icon="book" title="Aún no tienes palabras propias">
            <p>También puedes enseñarlas desde el formulario: si corriges una categoría, te ofreceremos recordarla.</p>
            <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
              Agregar palabra
            </button>
          </EmptyState>
        </Card>
      ) : (
        <>
          {data.vocabulary.length > 6 && (
            <label className="search-box">
              <Icon name="search" size={18} />
              <input type="search" placeholder="Buscar palabra" aria-label="Buscar palabra" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
          <Card>
            {terms.length === 0 ? (
              <p className="card-note">Ninguna palabra coincide con “{query}”.</p>
            ) : (
              <ul className="entry-list" aria-label="Palabras propias">
                {terms.map((t) => {
                  const category = lookups.category(t.categoryId);
                  return (
                    <li key={t.id}>
                      <button type="button" className="entry-row" onClick={() => setEditing(t)}>
                        <span className="entry-icon" style={{ background: `${category.color}22`, ['--icon-color' as string]: category.color }} aria-hidden="true">
                          <EntityIcon icon={category.icon} className="entity-icon" />
                        </span>
                        <span className="entry-main">
                          <span className="entry-name">
                            <span className="sr-only">Editar </span>“{t.term}”
                          </span>
                          <span className="entry-detail">→ {vocabularyTarget(t, data)}</span>
                        </span>
                        <Icon name="chevronRight" size={18} className="entry-chevron" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}

      {editing && <VocabularySheet key={editing === 'new' ? 'new' : editing.id} term={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VocabularySheet({ term, onClose }: { term: VocabularyTerm | null; onClose(): void }) {
  const { data, repos, refresh, notify, confirm } = useApp();
  const [text, setText] = useState(term?.term ?? '');
  const [categoryId, setCategoryId] = useState(term?.categoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(term?.subcategoryId ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const ids = { term: useId(), category: useId(), sub: useId(), hint: useId() };

  const categories = data.categories.filter((c) => !c.archived || c.id === term?.categoryId);
  const category = data.categories.find((c) => c.id === categoryId);
  const subcategories = category?.subcategories.filter((s) => !s.archived || s.id === term?.subcategoryId) ?? [];

  // Vista previa: cómo se interpretaría un registro con la palabra (incluyendo el cambio sin guardar).
  const example = useMemo(() => {
    const normalized = normalizeTerm(text);
    if (!normalized || !categoryId) return null;
    const draft: VocabularyTerm = {
      id: term?.id ?? 'draft',
      term: text,
      normalized,
      categoryId,
      subcategoryId: subcategoryId || null,
      createdAt: '',
      updatedAt: '',
    };
    const vocabulary = [...data.vocabulary.filter((t) => t.id !== draft.id), draft];
    const sample = `12000 ${text.trim()}`;
    const result = quickEntryParser.parse(sample, { ...data, vocabulary, now: new Date() });
    const match = result.matches.find((m) => m.field === 'category');
    return { sample, label: match?.label ?? null };
  }, [text, categoryId, subcategoryId, data, term]);

  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const input = { term: text, categoryId, subcategoryId: subcategoryId || null };
    try {
      if (term) await repos.vocabulary.update(term.id, input);
      else await repos.vocabulary.create(input);
      await refresh();
      notify(term ? 'Palabra actualizada' : 'Palabra agregada');
      onClose();
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!term) return;
    const ok = await confirm({
      title: 'Eliminar palabra',
      message: `¿Eliminar “${term.term}”? Tus gastos no se modifican; solo dejará de reconocerse al registrar.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await repos.vocabulary.remove(term.id);
      await refresh();
      notify('Palabra eliminada');
      onClose();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <Sheet
      title={term ? 'Editar palabra' : 'Nueva palabra'}
      onClose={onClose}
      footer={
        <>
          {term && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar palabra" onClick={() => void remove()}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="vocabulary-form" className="button button-primary button-grow" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="vocabulary-form" className="form" onSubmit={save} noValidate>
        <div className="field">
          <label className="field-label" htmlFor={ids.term}>
            Palabra o expresión
          </label>
          <input
            id={ids.term}
            name="term"
            type="text"
            value={text}
            maxLength={VOCABULARY_LIMITS.termMax}
            placeholder="Ej: onces, corrientazo, pan de bono"
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="next"
            autoFocus={!term}
            onChange={(e) => {
              setText(e.target.value);
              clear('term');
            }}
            aria-invalid={Boolean(errors.term)}
            aria-describedby={errors.term ? `${ids.term}-error` : ids.hint}
          />
          {errors.term ? (
            <span id={`${ids.term}-error`} className="field-error">
              {errors.term}
            </span>
          ) : (
            <span id={ids.hint} className="field-hint">
              Sin números. No distingue mayúsculas ni tildes.
            </span>
          )}
        </div>

        <div className="field">
          <label className="field-label" htmlFor={ids.category}>
            Categoría
          </label>
          <select
            id={ids.category}
            name="categoryId"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategoryId('');
              clear('categoryId', 'subcategoryId');
            }}
            aria-invalid={Boolean(errors.categoryId)}
            aria-describedby={errors.categoryId ? `${ids.category}-error` : undefined}
          >
            <option value="">Selecciona…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {errors.categoryId && (
            <span id={`${ids.category}-error`} className="field-error">
              {errors.categoryId}
            </span>
          )}
        </div>

        {subcategories.length > 0 && (
          <div className="field">
            <label className="field-label" htmlFor={ids.sub}>
              Subcategoría (opcional)
            </label>
            <select
              id={ids.sub}
              name="subcategoryId"
              value={subcategoryId}
              onChange={(e) => {
                setSubcategoryId(e.target.value);
                clear('subcategoryId');
              }}
              aria-invalid={Boolean(errors.subcategoryId)}
            >
              <option value="">Ninguna</option>
              {subcategories.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {errors.subcategoryId && <span className="field-error">{errors.subcategoryId}</span>}
          </div>
        )}

        {example && (
          <p className="vocab-example" aria-live="polite" data-testid="vocab-example">
            “{example.sample}” → {example.label ? <strong>{example.label}</strong> : 'sin categoría reconocida'}
          </p>
        )}
      </form>
    </Sheet>
  );
}
