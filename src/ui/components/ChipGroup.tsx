import { useId } from 'react';
import { readableTextOn } from './color';
import { EntityIcon } from './EntityIcon';

export interface ChipOption {
  id: string;
  label: string;
  icon?: string;
  color?: string;
}

interface ChipGroupProps {
  label: string;
  options: ChipOption[];
  value: string | null;
  onChange(id: string): void;
  layout?: 'wrap' | 'scroll' | 'grid';
  error?: string;
}

/** Grupo de selección única con chips táctiles (más rápido que un select en móvil). */
export function ChipGroup({ label, options, value, onChange, layout = 'wrap', error }: ChipGroupProps) {
  const errorId = useId();
  return (
    <fieldset className="field" aria-describedby={error ? errorId : undefined}>
      <legend className="field-label">{label}</legend>
      <div className={`chips chips-${layout}`} role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const selected = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`chip${selected ? ' selected' : ''}`}
              style={selected && o.color ? { background: o.color, borderColor: o.color, color: readableTextOn(o.color) } : undefined}
              onClick={() => onChange(o.id)}
            >
              {o.icon && <EntityIcon icon={o.icon} size={layout === 'grid' ? 22 : 18} fallback="help" />}
              <span>{o.label}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
