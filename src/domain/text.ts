/** Minúsculas, sin tildes ni espacios sobrantes; para comparar y buscar. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function newId(): string {
  return crypto.randomUUID();
}
