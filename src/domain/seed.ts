import type { Account, Category, PaymentMethod } from './types';
import { normalizeText } from './text';

interface CategorySeed {
  name: string;
  icon: string;
  color: string;
  subcategories: string[];
}

const CATEGORY_SEEDS: CategorySeed[] = [
  { name: 'Alimentación', icon: '🍽️', color: '#f97316', subcategories: ['Mercado', 'Restaurantes', 'Almuerzo', 'Domicilios', 'Café y snacks', 'Panadería'] },
  { name: 'Transporte', icon: '🚌', color: '#3b82f6', subcategories: ['Transporte público', 'Taxi y apps', 'Gasolina', 'Parqueadero', 'Peajes', 'Mantenimiento vehículo'] },
  { name: 'Hogar', icon: '🏠', color: '#8b5cf6', subcategories: ['Arriendo', 'Servicios públicos', 'Internet y TV', 'Aseo', 'Muebles y enseres', 'Reparaciones'] },
  { name: 'Compras', icon: '🛍️', color: '#ec4899', subcategories: ['Artículos personales', 'Regalos', 'Papelería', 'Ferretería', 'Varios'] },
  { name: 'Entretenimiento', icon: '🎬', color: '#eab308', subcategories: ['Cine', 'Salidas', 'Eventos y conciertos', 'Juegos', 'Viajes', 'Deportes'] },
  { name: 'Salud', icon: '🩺', color: '#ef4444', subcategories: ['Medicamentos', 'Consultas médicas', 'Odontología', 'EPS y prepagada', 'Exámenes', 'Gimnasio'] },
  { name: 'Educación', icon: '📚', color: '#14b8a6', subcategories: ['Matrícula', 'Cursos', 'Libros', 'Materiales', 'Certificaciones'] },
  { name: 'Ropa', icon: '👕', color: '#a855f7', subcategories: ['Prendas', 'Calzado', 'Accesorios', 'Lavandería'] },
  { name: 'Tecnología', icon: '💻', color: '#06b6d4', subcategories: ['Celular', 'Computador', 'Accesorios tecnológicos', 'Software', 'Reparaciones técnicas'] },
  { name: 'Suscripciones', icon: '🔁', color: '#6366f1', subcategories: ['Streaming', 'Música', 'Apps y software', 'Plan de celular', 'Membresías'] },
  { name: 'Deudas', icon: '💳', color: '#64748b', subcategories: ['Tarjeta de crédito', 'Préstamos', 'Crédito de vehículo', 'Crédito hipotecario', 'Intereses'] },
  { name: 'Mascotas', icon: '🐾', color: '#84cc16', subcategories: ['Comida', 'Veterinario', 'Accesorios', 'Aseo y peluquería'] },
  { name: 'Otros', icon: '📦', color: '#94a3b8', subcategories: ['Impuestos', 'Donaciones', 'Imprevistos', 'Varios'] },
];

const ACCOUNT_SEEDS: Array<[string, string]> = [
  ['Efectivo', '💵'],
  ['Nequi', '📱'],
  ['Daviplata', '📱'],
  ['Bancolombia', '🏦'],
  ['Otro banco', '🏦'],
  ['Tarjeta débito', '💳'],
  ['Tarjeta crédito', '💳'],
];

const PAYMENT_METHOD_SEEDS: Array<[string, string]> = [
  ['Efectivo', '💵'],
  ['Tarjeta débito', '💳'],
  ['Tarjeta crédito', '💳'],
  ['Transferencia', '🔄'],
  ['PSE', '🌐'],
  ['Pago móvil', '📲'],
  ['Otro', '➕'],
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
  'acc-tarjeta-debito': 'pm-tarjeta-debito',
  'acc-tarjeta-credito': 'pm-tarjeta-credito',
};

export function seedAccounts(now: string): Account[] {
  return seedCatalog('acc', ACCOUNT_SEEDS, now).map((a) => ({
    ...a,
    defaultPaymentMethodId: SEED_ACCOUNT_DEFAULT_METHOD[a.id] ?? null,
  }));
}

export function seedPaymentMethods(now: string): PaymentMethod[] {
  return seedCatalog('pm', PAYMENT_METHOD_SEEDS, now);
}
