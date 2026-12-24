import { useState, type FormEvent, type ReactNode } from 'react';
import { ValidationError, errorMessage, type FieldErrors } from '../../domain/errors';
import { LIMITS } from '../../domain/validation';
import { useApp } from '../../app/AppContext';
import { ENTITY_ICON_LABELS, EntityIcon, resolveEntityIcon, type EntityIconKey } from '../components/EntityIcon';

export interface EntryValues {
  name: string;
  icon: string;
  color: string;
  /** Solo para cuentas. */
  defaultPaymentMethodId?: string | null;
}

export const CATEGORY_COLORS = [
  '#f97316', '#3b82f6', '#8b5cf6', '#ec4899', '#eab308', '#ef4444',
  '#14b8a6', '#a855f7', '#06b6d4', '#6366f1', '#64748b', '#84cc16', '#94a3b8', '#0f766e',
];

interface EntryFormProps {
  id: string;
  initial: EntryValues;
  icons: EntityIconKey[];
  showColor?: boolean;
  /** Si se indica, muestra el selector de método de pago por defecto (cuentas). */
  methodOptions?: Array<{ id: string; label: string }>;
  onSubmit(values: EntryValues): Promise<void>;
  children?: ReactNode;
}

/** Formulario de nombre, ícono y (opcional) color para elementos de catálogo. */
export function EntryForm({ id, initial, icons, showColor = false, methodOptions, onSubmit, children }: EntryFormProps) {
  const { notify } = useApp();
  // Los emojis de versiones anteriores se muestran (y se guardan) como su ícono equivalente.
  const [values, setValues] = useState<EntryValues>(() => ({ ...initial, icon: resolveEntityIcon(initial.icon, icons[0]) }));
  const [errors, setErrors] = useState<FieldErrors>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await onSubmit(values);
      setErrors({});
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    }
  };

  return (
    <form id={id} className="form" onSubmit={submit} noValidate>
      <label className="field">
        <span className="field-label">Nombre</span>
        <input
          name="name"
          type="text"
          value={values.name}
          maxLength={LIMITS.nameMax}
          autoComplete="off"
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && <span className="field-error">{errors.name}</span>}
      </label>

      <fieldset className="field">
        <legend className="field-label">Ícono</legend>
        <div className="icon-picker">
          {icons.map((icon) => (
            <button
              key={icon}
              type="button"
              className={`icon-option${values.icon === icon ? ' selected' : ''}`}
              aria-pressed={values.icon === icon}
              aria-label={`Ícono ${ENTITY_ICON_LABELS[icon]}`}
              title={ENTITY_ICON_LABELS[icon]}
              onClick={() => setValues((v) => ({ ...v, icon }))}
            >
              <EntityIcon icon={icon} size={22} />
            </button>
          ))}
        </div>
      </fieldset>

      {showColor && (
        <fieldset className="field">
          <legend className="field-label">Color</legend>
          <div className="color-picker">
            {CATEGORY_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-option${values.color === color ? ' selected' : ''}`}
                style={{ background: color }}
                aria-pressed={values.color === color}
                aria-label={`Color ${color}`}
                onClick={() => setValues((v) => ({ ...v, color }))}
              />
            ))}
          </div>
          {errors.color && <span className="field-error">{errors.color}</span>}
        </fieldset>
      )}
      {methodOptions && (
        <label className="field">
          <span className="field-label">Método de pago por defecto</span>
          <select
            name="defaultPaymentMethodId"
            value={values.defaultPaymentMethodId ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, defaultPaymentMethodId: e.target.value || null }))}
            aria-invalid={Boolean(errors.defaultPaymentMethodId)}
          >
            <option value="">Ninguno (usar el último)</option>
            {methodOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <span className="field-hint">Se selecciona automáticamente al elegir esta cuenta.</span>
          {errors.defaultPaymentMethodId && <span className="field-error">{errors.defaultPaymentMethodId}</span>}
        </label>
      )}
      {children}
    </form>
  );
}
