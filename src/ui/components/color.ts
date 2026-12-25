function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Tinta de la marca (`--on-block`). */
export const INK = '#0a1f19';
const LIGHT_TEXT = '#ffffff';

/** Color de texto (oscuro o blanco) con mejor contraste sobre un fondo `#rrggbb`. */
export function readableTextOn(background: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return LIGHT_TEXT;
  return contrastRatio(background, INK) >= contrastRatio(background, LIGHT_TEXT) ? INK : LIGHT_TEXT;
}
