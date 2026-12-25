import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { ROUTES } from '../../app/router';
import type { Category, Subcategory } from '../../domain/types';
import { LIMITS } from '../../domain/validation';
import { CATEGORY_COLORS, EntryForm } from '../catalog/EntryForm';
import { EntryRow } from '../catalog/EntryRow';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { CATEGORY_ICON_KEYS } from '../components/EntityIcon';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';

/** `'new'` para crear; un id para editar (se lee siempre del estado actualizado). */
type Editing = string | 'new' | null;

export function CategoriesScreen() {
  const { data } = useApp();
  const [editing, setEditing] = useState<Editing>(null);
  const active = data.categories.filter((c) => !c.archived);
  const archived = data.categories.filter((c) => c.archived);
  const current = editing && editing !== 'new' ? data.categories.find((c) => c.id === editing) ?? null : null;

  const renderList = (list: Category[]) => (
    <ul className="entry-list">
      {list.map((c) => (
        <EntryRow
          key={c.id}
          icon={c.icon}
          name={c.name}
          color={c.color}
          archived={c.archived}
          detail={`${c.subcategories.filter((s) => !s.archived).length} subcategorías`}
          onClick={() => setEditing(c.id)}
        />
      ))}
    </ul>
  );

  return (
    <div className="screen">
      <ScreenHeader
        title="Categorías"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nueva
          </button>
        }
      />
      {renderList(active)}
      {archived.length > 0 && (
        <section>
          <h2 className="section-title">Archivadas</h2>
          {renderList(archived)}
        </section>
      )}
      {editing && (editing === 'new' || current) && (
        <CategorySheet key={editing} category={current} onClose={() => setEditing(null)} onCreated={(id) => setEditing(id)} />
      )}
    </div>
  );
}

function CategorySheet({ category, onClose, onCreated }: { category: Category | null; onClose(): void; onCreated(id: string): void }) {
  const { repos, refresh, notify } = useApp();
  const { run, removeOrArchive } = useCatalogActions();

  return (
    <Sheet
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      onClose={onClose}
      footer={
        <>
          {category && (
            <>
              <button
                type="button"
                className="button button-secondary"
                onClick={async () => {
                  const ok = await run(() => repos.categories.setArchived(category.id, !category.archived), category.archived ? 'Categoría restaurada' : 'Categoría archivada');
                  if (ok) onClose();
                }}
              >
                <Icon name={category.archived ? 'restore' : 'archive'} size={18} /> {category.archived ? 'Restaurar' : 'Archivar'}
              </button>
              <button
                type="button"
                className="icon-button danger"
                aria-label="Eliminar categoría"
                onClick={async () => {
                  const ok = await removeOrArchive({
                    name: category.name,
                    usage: () => repos.categories.usageCount(category.id),
                    remove: () => repos.categories.remove(category.id),
                    archive: () => repos.categories.setArchived(category.id, true),
                  });
                  if (ok) onClose();
                }}
              >
                <Icon name="trash" />
              </button>
            </>
          )}
          <button type="submit" form="category-form" className="button button-primary button-grow">
            {category ? 'Guardar' : 'Crear'}
          </button>
        </>
      }
    >
      <EntryForm
        id="category-form"
        showColor
        icons={CATEGORY_ICON_KEYS}
        initial={{ name: category?.name ?? '', icon: category?.icon ?? 'package', color: category?.color ?? CATEGORY_COLORS[0] ?? '#0f766e' }}
        onSubmit={async (values) => {
          if (category) {
            await repos.categories.update(category.id, values);
            await refresh();
            notify('Categoría actualizada');
            onClose();
          } else {
            const created = await repos.categories.create(values);
            await refresh();
            notify('Categoría creada. Ahora puedes agregar subcategorías.');
            onCreated(created.id);
          }
        }}
      />
      {category && <SubcategoryManager category={category} />}
    </Sheet>
  );
}

function SubcategoryManager({ category }: { category: Category }) {
  const { repos } = useApp();
  const { run, removeOrArchive } = useCatalogActions();
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await run(() => repos.categories.addSubcategory(category.id, newName), 'Subcategoría agregada');
    if (ok) setNewName('');
  };

  const saveRename = async () => {
    if (!renaming) return;
    const target = renaming;
    setRenaming(null);
    const original = category.subcategories.find((s) => s.id === target.id);
    if (original && original.name !== target.name.trim()) {
      await run(() => repos.categories.renameSubcategory(category.id, target.id, target.name), 'Subcategoría renombrada');
    }
  };

  const remove = (sub: Subcategory) =>
    removeOrArchive({
      name: sub.name,
      usage: () => repos.categories.subcategoryUsageCount(sub.id),
      remove: () => repos.categories.removeSubcategory(category.id, sub.id),
      archive: () => repos.categories.setSubcategoryArchived(category.id, sub.id, true),
    });

  return (
    <section className="subcategories" aria-label="Subcategorías">
      <h3 className="field-label">Subcategorías</h3>
      <ul className="sub-list">
        {category.subcategories.map((sub) => (
          <li key={sub.id} className={sub.archived ? 'archived' : undefined}>
            {renaming?.id === sub.id ? (
              <input
                type="text"
                value={renaming.name}
                maxLength={LIMITS.nameMax}
                aria-label="Nuevo nombre"
                autoFocus
                onChange={(e) => setRenaming({ id: sub.id, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void saveRename();
                  }
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setRenaming(null);
                  }
                }}
                onBlur={() => void saveRename()}
              />
            ) : (
              <span className="sub-name">
                {sub.name}
                {sub.archived && <span className="tag">Archivada</span>}
              </span>
            )}
            <span className="sub-actions">
              <button type="button" className="icon-button small" aria-label={`Renombrar ${sub.name}`} onClick={() => setRenaming({ id: sub.id, name: sub.name })}>
                <Icon name="edit" size={18} />
              </button>
              <button
                type="button"
                className="icon-button small"
                aria-label={`${sub.archived ? 'Restaurar' : 'Archivar'} ${sub.name}`}
                onClick={() => void run(() => repos.categories.setSubcategoryArchived(category.id, sub.id, !sub.archived))}
              >
                <Icon name={sub.archived ? 'restore' : 'archive'} size={18} />
              </button>
              <button type="button" className="icon-button small danger" aria-label={`Eliminar ${sub.name}`} onClick={() => void remove(sub)}>
                <Icon name="trash" size={18} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form className="sub-add" onSubmit={add}>
        <input
          type="text"
          value={newName}
          maxLength={LIMITS.nameMax}
          placeholder="Nueva subcategoría"
          aria-label="Nueva subcategoría"
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="button button-secondary button-small" disabled={!newName.trim()}>
          Agregar
        </button>
      </form>
    </section>
  );
}
