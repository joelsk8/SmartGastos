import { forwardRef, useId } from 'react';
import { digitsToAmount, formatNumber } from '../../domain/money';

interface AmountFieldProps {
  label: string;
  value: number | null;
  onChange(value: number | null): void;
  error?: string;
  name?: string;
  size?: 'large' | 'normal';
}

/** Campo de valor en pesos: teclado numérico y separadores de miles mientras se escribe. */
export const AmountField = forwardRef<HTMLInputElement, AmountFieldProps>(function AmountField(
  { label, value, onChange, error, name = 'amount', size = 'large' },
  ref,
) {
  const errorId = useId();
  return (
    <label className={`field amount-field amount-${size}`}>
      <span className="field-label">{label}</span>
      <span className="amount-input">
        <span aria-hidden="true">$</span>
        <input
          ref={ref}
          name={name}
          type="text"
          inputMode="numeric"
          pattern="[0-9.]*"
          autoComplete="off"
          enterKeyHint="next"
          placeholder="0"
          value={value === null ? '' : formatNumber(value)}
          onChange={(e) => onChange(digitsToAmount(e.target.value))}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
        />
      </span>
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </label>
  );
});
