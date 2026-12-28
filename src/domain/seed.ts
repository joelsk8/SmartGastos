import type { Account, AccountKind, Category, ID, PaymentMethod } from './types';
import { normalizeText } from './text';

interface CategorySeed {
  name: string;
  icon: string;
  color: string;
  subcategories: string[];
}

const CATEGORY_SEEDS: CategorySeed[] = [
  { name: 'Alimentación', icon: 'utensils', color: '#f97316', subcategories: ['Mercado', 'Restaurantes', 'Almuerzo', 'Domicilios', 'Café y snacks', 'Panadería'] },
  { name: 'Transporte', icon: 'bus', color: '#3b82f6', subcategories: ['Transporte público', 'Taxi y apps', 'Gasolina', 'Parqueadero', 'Peajes', 'Mantenimiento vehículo'] },
  { name: 'Hogar', icon: 'house', color: '#8b5cf6', subcategories: ['Arriendo', 'Servicios públicos', 'Internet y TV', 'Aseo', 'Muebles y enseres', 'Reparaciones'] },
  { name: 'Compras', icon: 'shopping-bag', color: '#ec4899', subcategories: ['Artículos personales', 'Regalos', 'Papelería', 'Ferretería', 'Varios'] },
  { name: 'Entretenimiento', icon: 'clapperboard', color: '#eab308', subcategories: ['Cine', 'Salidas', 'Eventos y conciertos', 'Juegos', 'Viajes', 'Deportes'] },
  { name: 'Salud', icon: 'stethoscope', color: '#ef4444', subcategories: ['Medicamentos', 'Consultas médicas', 'Odontología', 'EPS y prepagada', 'Exámenes', 'Gimnasio'] },
  { name: 'Educación', icon: 'graduation-cap', color: '#14b8a6', subcategories: ['Matrícula', 'Cursos', 'Libros', 'Materiales', 'Certificaciones'] },
  { name: 'Ropa', icon: 'shirt', color: '#a855f7', subcategories: ['Prendas', 'Calzado', 'Accesorios', 'Lavandería'] },
  { name: 'Tecnología', icon: 'laptop', color: '#06b6d4', subcategories: ['Celular', 'Computador', 'Accesorios tecnológicos', 'Software', 'Reparaciones técnicas'] },
  { name: 'Suscripciones', icon: 'repeat', color: '#6366f1', subcategories: ['Streaming', 'Música', 'Apps y software', 'Plan de celular', 'Membresías'] },
  { name: 'Deudas', icon: 'credit-card', color: '#64748b', subcategories: ['Tarjeta de crédito', 'Préstamos', 'Crédito de vehículo', 'Crédito hipotecario', 'Intereses'] },
  { name: 'Mascotas', icon: 'paw-print', color: '#84cc16', subcategories: ['Comida', 'Veterinario', 'Accesorios', 'Aseo y peluquería'] },
  { name: 'Otros', icon: 'package', color: '#94a3b8', subcategories: ['Impuestos', 'Donaciones', 'Imprevistos', 'Varios'] },
];

/** Cuentas iniciales: [nombre, clave del ícono]. */
const ACCOUNT_SEEDS: Array<[string, string]> = [
  ['Efectivo', 'banknote'],
  ['Nequi', 'smartphone'],
  ['Daviplata', 'smartphone'],
  ['Bancolombia', 'landmark'],
  ['Nu', 'landmark'],
  ['Otro banco', 'landmark'],
  ['Tarjeta débito', 'credit-card'],
];

/** Id de la cuenta Nu (datos iniciales y migración v4). */
export const NU_ACCOUNT_ID = 'acc-nu';

const PAYMENT_METHOD_SEEDS: Array<[string, string]> = [
  ['Efectivo', 'banknote'],
  ['Tarjeta débito', 'credit-card'],
  ['Tarjeta crédito', 'credit-card'],
  ['Transferencia', 'arrow-left-right'],
  ['PSE', 'globe'],
  ['Pago móvil', 'smartphone'],
  ['Otro', 'plus'],
];

/** Convierte un nombre en un identificador legible: "Café y snacks" → "cafe-y-snacks". */
export function slugify(name: string): string {
  return normalizeText(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function seedCategories(now: string): Category[] {
  return CATEGORY_SEEDS.map((seed, index) => {
    const id = `cat-${slugify(seed.name)}`;
    return {
      id,
      name: seed.name,
      icon: seed.icon,
      color: seed.color,
      archived: false,
      order: index,
      subcategories: seed.subcategories.map((name) => ({
        id: `${id}--${slugify(name)}`,
        name,
        archived: false,
      })),
      createdAt: now,
      updatedAt: now,
    };
  });
}

function seedCatalog(prefix: string, seeds: Array<[string, string]>, now: string) {
  return seeds.map(([name, icon], index) => ({
    id: `${prefix}-${slugify(name)}`,
    name,
    icon,
    archived: false,
    order: index,
    createdAt: now,
    updatedAt: now,
  }));
}

/** Método de pago por defecto de las cuentas iniciales (las ambiguas quedan sin valor). */
export const SEED_ACCOUNT_DEFAULT_METHOD: Record<string, string> = {
  'acc-efectivo': 'pm-efectivo',
  'acc-nequi': 'pm-pago-movil',
  'acc-daviplata': 'pm-pago-movil',
  [NU_ACCOUNT_ID]: 'pm-tarjeta-credito',
  'acc-tarjeta-debito': 'pm-tarjeta-debito',
  // Cuenta genérica de versiones anteriores a v6; ya no se crea.
  'acc-tarjeta-credito': 'pm-tarjeta-credito',
};

/** Nombres que representan a Nu, aunque el usuario haya creado la cuenta por su lado. */
export const NU_NAMES: ReadonlySet<string> = new Set(['nu', 'nubank', 'nu bank', 'nu colombia']);

/** Tipo de una cuenta de dinero propio, según su nombre e ícono (los datos antiguos pueden tener un emoji). */
function inferOwnKind(account: { name: string; icon: string }): AccountKind {
  const name = normalizeText(account.name);
  if (/\b(efectivo|cash)\b/.test(name) || ['banknote', '💵'].includes(account.icon)) return 'cash';
  if (/\b(nequi|daviplata|billetera)\b/.test(name) || ['smartphone', 'wallet', '📱', '📲', '👛'].includes(account.icon)) return 'wallet';
  return 'bank';
}

/**
 * Deduce el tipo de una cuenta anterior a v5. Es tarjeta de crédito por su método por
 * defecto, por llamarse "… crédito" o por ser Nu (salvo que use otro método).
 */
export function inferAccountKind(account: { name: string; icon: string; defaultPaymentMethodId?: string | null }): AccountKind {
  const name = normalizeText(account.name);
  if (account.defaultPaymentMethodId === 'pm-tarjeta-credito') return 'credit';
  if (/\bcredito\b/.test(name)) return 'credit';
  return NU_NAMES.has(name) && !account.defaultPaymentMethodId ? 'credit' : inferOwnKind(account);
}

/** Cuenta de una versión anterior: sin tipo (v1–v4) o con `asset` para todo el dinero propio (v5). */
export type StoredAccount = Omit<Account, 'kind' | 'initialBalance' | 'dueDay'> & {
  kind?: AccountKind | 'asset';
  initialBalance?: number | null;
  dueDay?: number | null;
};

/** Completa una cuenta anterior (migración de la base y de respaldos). Lo que el usuario ya eligió no cambia. */
export function upgradeAccount(account: StoredAccount): Account {
  return {
    ...account,
    kind: account.kind === 'asset' ? inferOwnKind(account) : (account.kind ?? inferAccountKind(account)),
    initialBalance: account.initialBalance ?? null,
    dueDay: account.dueDay ?? null,
  };
}

const GENERIC_CARD_NAMES: ReadonlySet<string> = new Set(['tarjeta', 'credito', 'tarjeta credito', 'tarjeta de credito', 'tarjetas de credito']);

/** Tarjeta sin nombre propio ("Tarjeta crédito"): puede ser la misma que otra ya identificada. */
export function isGenericCard(account: Account): boolean {
  return account.kind === 'credit' && GENERIC_CARD_NAMES.has(normalizeText(account.name));
}

/**
 * Tarjetas genéricas que sobran: hay otra tarjeta con nombre propio y la genérica está vacía (sin
 * registros, deuda ni día de pago). Si tiene algún dato se conserva; el usuario decide si la une.
 */
export function redundantGenericCards(accounts: readonly Account[], usedIds: ReadonlySet<ID>): Account[] {
  if (!accounts.some((a) => a.kind === 'credit' && !a.archived && !isGenericCard(a))) return [];
  return accounts.filter((a) => isGenericCard(a) && !usedIds.has(a.id) && !a.initialBalance && a.dueDay === null);
}

export function seedAccounts(now: string): Account[] {
  return seedCatalog('acc', ACCOUNT_SEEDS, now).map((a) =>
    upgradeAccount({ ...a, defaultPaymentMethodId: SEED_ACCOUNT_DEFAULT_METHOD[a.id] ?? null }),
  );
}

export function seedPaymentMethods(now: string): PaymentMethod[] {
  return seedCatalog('pm', PAYMENT_METHOD_SEEDS, now);
}
