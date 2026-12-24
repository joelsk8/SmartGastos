import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  CircleCheck,
  CircleQuestionMark,
  Clapperboard,
  Coffee,
  Coins,
  CreditCard,
  Dumbbell,
  Fuel,
  Gift,
  Globe,
  GraduationCap,
  House,
  Landmark,
  Laptop,
  Lightbulb,
  Package,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Plus,
  QrCode,
  Receipt,
  Repeat,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Trophy,
  Utensils,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';

/**
 * Íconos de categorías, cuentas y métodos de pago (Lucide).
 *
 * El campo `icon` de los datos guarda una de estas claves. Los datos creados antes
 * guardaban un emoji: se traduce al pintar (LEGACY_EMOJI), sin modificar IndexedDB
 * ni los respaldos, y se convierte a clave cuando el usuario edita el elemento.
 */
export const ENTITY_ICONS = {
  utensils: Utensils,
  coffee: Coffee,
  'shopping-cart': ShoppingCart,
  bus: Bus,
  car: Car,
  fuel: Fuel,
  house: House,
  lightbulb: Lightbulb,
  wifi: Wifi,
  'shopping-bag': ShoppingBag,
  gift: Gift,
  clapperboard: Clapperboard,
  trophy: Trophy,
  plane: Plane,
  stethoscope: Stethoscope,
  pill: Pill,
  dumbbell: Dumbbell,
  'graduation-cap': GraduationCap,
  'book-open': BookOpen,
  shirt: Shirt,
  laptop: Laptop,
  smartphone: Smartphone,
  repeat: Repeat,
  'credit-card': CreditCard,
  'paw-print': PawPrint,
  package: Package,
  banknote: Banknote,
  landmark: Landmark,
  wallet: Wallet,
  'piggy-bank': PiggyBank,
  coins: Coins,
  briefcase: Briefcase,
  'arrow-left-right': ArrowLeftRight,
  globe: Globe,
  'qr-code': QrCode,
  plus: Plus,
  receipt: Receipt,
  'circle-check': CircleCheck,
  help: CircleQuestionMark,
} satisfies Record<string, LucideIcon>;

export type EntityIconKey = keyof typeof ENTITY_ICONS;

/** Opciones de los selectores de ícono. */
export const CATEGORY_ICON_KEYS: EntityIconKey[] = [
  'utensils', 'coffee', 'shopping-cart', 'bus', 'car', 'fuel', 'house', 'lightbulb', 'wifi', 'shopping-bag',
  'gift', 'clapperboard', 'trophy', 'plane', 'stethoscope', 'pill', 'dumbbell', 'graduation-cap', 'book-open',
  'shirt', 'laptop', 'smartphone', 'repeat', 'credit-card', 'paw-print', 'package',
];
export const ACCOUNT_ICON_KEYS: EntityIconKey[] = ['banknote', 'smartphone', 'landmark', 'credit-card', 'wallet', 'piggy-bank', 'coins', 'briefcase'];
export const METHOD_ICON_KEYS: EntityIconKey[] = ['banknote', 'credit-card', 'arrow-left-right', 'globe', 'qr-code', 'smartphone', 'receipt', 'circle-check', 'plus'];

/** Nombre legible de cada ícono (para lectores de pantalla). */
export const ENTITY_ICON_LABELS: Record<EntityIconKey, string> = {
  utensils: 'Cubiertos', coffee: 'Café', 'shopping-cart': 'Carrito', bus: 'Bus', car: 'Carro', fuel: 'Gasolina',
  house: 'Casa', lightbulb: 'Bombillo', wifi: 'Internet', 'shopping-bag': 'Bolsa de compras', gift: 'Regalo',
  clapperboard: 'Cine', trophy: 'Trofeo', plane: 'Avión', stethoscope: 'Salud', pill: 'Medicamento', dumbbell: 'Gimnasio',
  'graduation-cap': 'Educación', 'book-open': 'Libro', shirt: 'Ropa', laptop: 'Computador', smartphone: 'Celular',
  repeat: 'Repetición', 'credit-card': 'Tarjeta', 'paw-print': 'Mascota', package: 'Paquete', banknote: 'Billete',
  landmark: 'Banco', wallet: 'Billetera', 'piggy-bank': 'Alcancía', coins: 'Monedas', briefcase: 'Maletín',
  'arrow-left-right': 'Transferencia', globe: 'En línea', 'qr-code': 'Código QR', plus: 'Otro', receipt: 'Recibo',
  'circle-check': 'Confirmado', help: 'Desconocido',
};

/** Emojis que usaban las versiones anteriores (datos iniciales y selectores) → clave. */
const LEGACY_EMOJI: Record<string, EntityIconKey> = {
  '🍽': 'utensils', '🍔': 'utensils', '☕': 'coffee', '🛒': 'shopping-cart', '🚌': 'bus', '🚗': 'car', '⛽': 'fuel',
  '🏠': 'house', '💡': 'lightbulb', '🛍': 'shopping-bag', '🎁': 'gift', '🎬': 'clapperboard', '⚽': 'trophy',
  '✈': 'plane', '🩺': 'stethoscope', '💊': 'pill', '📚': 'graduation-cap', '🎓': 'graduation-cap', '👕': 'shirt',
  '💻': 'laptop', '📱': 'smartphone', '📲': 'smartphone', '🔁': 'repeat', '🔄': 'arrow-left-right', '💳': 'credit-card',
  '🐾': 'paw-print', '📦': 'package', '💵': 'banknote', '🏦': 'landmark', '👛': 'wallet', '🐷': 'piggy-bank',
  '🪙': 'coins', '💰': 'piggy-bank', '💼': 'briefcase', '🌐': 'globe', '➕': 'plus', '🧾': 'receipt', '✅': 'circle-check',
  '❔': 'help',
};

function isKey(value: string): value is EntityIconKey {
  return Object.prototype.hasOwnProperty.call(ENTITY_ICONS, value);
}

/** Clave de ícono para un valor guardado (clave, emoji anterior o desconocido). */
export function resolveEntityIcon(value: string | undefined, fallback: EntityIconKey = 'package'): EntityIconKey {
  const raw = (value ?? '').trim();
  if (isKey(raw)) return raw;
  // Quita selectores de variación y modificadores (🍽️ → 🍽).
  const emoji = raw.replace(/[\uFE0E\uFE0F\u200D]|\uD83C[\uDFFB-\uDFFF]/g, '');
  return LEGACY_EMOJI[emoji] ?? fallback;
}

interface EntityIconProps {
  icon: string | undefined;
  size?: number;
  fallback?: EntityIconKey;
  className?: string;
  /** Color de la categoría: tiñe el ícono (ver .entity-icon). */
  color?: string;
}

/** Ícono decorativo de una categoría, cuenta o método de pago. */
export function EntityIcon({ icon, size = 20, fallback, className, color }: EntityIconProps) {
  const Component = ENTITY_ICONS[resolveEntityIcon(icon, fallback)];
  const style = color ? ({ '--icon-color': color } as CSSProperties) : undefined;
  return <Component size={size} strokeWidth={2} className={className} style={style} aria-hidden="true" focusable="false" />;
}
