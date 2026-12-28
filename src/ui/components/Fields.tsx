import { useId, type ReactNode } from 'react';

interface FieldProps {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
}

function useFieldIds(error?: string, hint?: ReactNode) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return { id, aria: { 'aria-invalid': Boolean(error), 'aria-describedby': describedBy } };
}

function Wrapper({ id, label, error, hint, children }: Omit<FieldProps, 'name'> & { id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && (
        <span id={`${id}-hint`} className="field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

interface TextFieldProps extends FieldProps {
  value: string;
  onChange(value: string): void;
  type?: 'text' | 'date';
  maxLength?: number;
  placeholder?: string;
  inputMode?: 'text' | 'numeric';
}

export function TextField({ label, name, error, hint, value, onChange, type = 'text', ...rest }: TextFieldProps) {
  const { id, aria } = useFieldIds(error, hint);
  return (
    <Wrapper id={id} label={label} error={error} hint={hint}>
      <input id={id} name={name} type={type} value={value} autoComplete="off" onChange={(e) => onChange(e.target.value)} {...rest} {...aria} />
    </Wrapper>
  );
}

interface SelectFieldProps extends FieldProps {
  value: string;
  onChange(value: string): void;
  options: Array<{ id: string; label: string }>;
  /** Primera opción con valor vacío. */
  empty?: string;
}

export function SelectField({ label, name, error, hint, value, onChange, options, empty }: SelectFieldProps) {
  const { id, aria } = useFieldIds(error, hint);
  return (
    <Wrapper id={id} label={label} error={error} hint={hint}>
      <select id={id} name={name} value={value} onChange={(e) => onChange(e.target.value)} {...aria}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </Wrapper>
  );
}
