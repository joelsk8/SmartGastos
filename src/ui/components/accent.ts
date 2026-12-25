/** Colores para cuentas y métodos de pago, que no tienen color propio en los datos. */
export const ACCENTS = ['#4fe3b5', '#ffa3cf', '#ff9d80', '#ffd05c', '#cbbcff', '#9dccff', '#d7f264', '#8fe0ea'] as const;

/** Las cuentas y métodos iniciales reciben un color fijo para que ninguno se repita entre sí. */
const FIXED: Record<string, number> = {
  'acc-efectivo': 0, 'acc-nequi': 1, 'acc-daviplata': 2, 'acc-bancolombia': 3,
  'acc-nu': 4, 'acc-otro-banco': 5, 'acc-tarjeta-debito': 6, 'acc-tarjeta-credito': 7,
  'pm-efectivo': 0, 'pm-tarjeta-debito': 6, 'pm-tarjeta-credito': 7, 'pm-transferencia': 5,
  'pm-pse': 3, 'pm-pago-movil': 1, 'pm-otro': 4,
};

/** Color estable por id: no cambia al reordenar, filtrar ni renombrar. */
export function accentFor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ACCENTS[(FIXED[id] ?? hash) % ACCENTS.length] ?? ACCENTS[0];
}
