export const MAX_AMOUNT = 999_999_999_999;

const currencyFormat = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** `18000` → `$ 18.000` */
export function formatCOP(amount: number): string {
  return currencyFormat.format(amount);
}

/** `18000` → `18.000` */
export function formatNumber(amount: number): string {
  return numberFormat.format(amount);
}

/** Versión compacta para ejes y etiquetas: `1.250.000` → `$1,3 M`. */
export function formatCompactCOP(amount: number): string {
  if (amount >= 1_000_000) return `$${trimDecimal(amount / 1_000_000)} M`;
  if (amount >= 1_000) return `$${trimDecimal(amount / 1_000)} k`;
  return `$${amount}`;
}

function trimDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 });
}

const MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  mil: 1_000,
  m: 1_000_000,
  millon: 1_000_000,
  millones: 1_000_000,
};

/**
 * Interpreta un valor escrito por el usuario como pesos enteros.
 * Acepta `18000`, `18.000`, `$18.000`, `18,000`, `18k`, `18 mil`, `1,5k`, `2m`.
 * Devuelve `null` si el texto no es un valor válido.
 */
export function parseAmount(text: string): number | null {
  const cleaned = text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^\$/, '')
    .replace(/cop$/, '')
    .replace(/\s+/g, '');
  const match = /^(\d+(?:[.,]\d+)*)(k|mil|millones|millon|m)?$/.exec(cleaned);
  if (!match) return null;
  const [, numeric = '', suffix] = match;
  const multiplier = suffix ? (MULTIPLIERS[suffix] ?? 1) : 1;

  let value: number;
  if (/^\d{1,3}([.,]\d{3})+$/.test(numeric)) {
    // Separadores de miles: 18.000 / 1.250.000 / 18,000
    value = Number(numeric.replace(/[.,]/g, ''));
  } else if (/^\d+$/.test(numeric)) {
    value = Number(numeric);
  } else if (/^\d+[.,]\d{1,2}$/.test(numeric)) {
    // Decimal: 1,5k / 18.5
    value = Number(numeric.replace(',', '.'));
  } else {
    return null;
  }

  const result = Math.round(value * multiplier);
  if (!Number.isFinite(result) || result <= 0 || result > MAX_AMOUNT) return null;
  return result;
}

/** Conserva solo los dígitos de un campo de valor y devuelve el entero (o null si está vacío). */
export function digitsToAmount(text: string): number | null {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return null;
  return Number(digits.slice(0, 12));
}
