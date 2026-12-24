/** Identificador estable de una entidad. */
export type ID = string;

/** Fecha local en formato `YYYY-MM-DD`. */
export type ISODate = string;

/** Hora local en formato `HH:mm` (24 h). */
export type TimeOfDay = string;

/** Marca de tiempo ISO-8601 completa (UTC). */
export type Timestamp = string;

interface Auditable {
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Subcategory {
  id: ID;
  name: string;
  archived: boolean;
}

export interface Category extends Auditable {
  id: ID;
  name: string;
  /** Clave del ícono (Lucide). Los datos anteriores pueden tener un emoji: la UI lo traduce. */
  icon: string;
  /** Color hexadecimal `#rrggbb` usado en gráficos. */
  color: string;
  archived: boolean;
  order: number;
  subcategories: Subcategory[];
}

/** Forma común de los catálogos simples (cuentas y métodos de pago). */
export interface CatalogEntry extends Auditable {
  id: ID;
  name: string;
  icon: string;
  archived: boolean;
  order: number;
}

export interface Account extends CatalogEntry {
  /** Método que se preselecciona al elegir esta cuenta (p. ej. Nequi → Pago móvil). */
  defaultPaymentMethodId: ID | null;
}

export type PaymentMethod = CatalogEntry;

export type BudgetPeriod = 'week' | 'month' | 'year';

export interface Budget extends Auditable {
  id: ID;
  /** `null` = presupuesto general (todas las categorías). */
  categoryId: ID | null;
  /** Límite en COP, entero positivo. */
  amount: number;
  period: BudgetPeriod;
  active: boolean;
}

export type BudgetInput = Pick<Budget, 'categoryId' | 'amount' | 'period' | 'active'>;

export interface Expense extends Auditable {
  id: ID;
  /** Valor en pesos colombianos (COP), entero positivo. */
  amount: number;
  description: string;
  date: ISODate;
  time: TimeOfDay;
  categoryId: ID;
  subcategoryId: ID | null;
  accountId: ID;
  paymentMethodId: ID;
  note: string;
  /** v3: gasto recurrente que lo generó (ausente en gastos manuales y en datos anteriores). */
  recurringId?: ID;
}

/** Datos editables de un gasto (sin metadatos ni origen). */
export type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'recurringId'>;

/** v3: palabra o expresión propia del usuario para el registro rápido ("onces" → Alimentación › Merienda). */
export interface VocabularyTerm extends Auditable {
  id: ID;
  /** Tal como la escribió el usuario. */
  term: string;
  /** Clave normalizada (minúsculas, sin tildes ni signos); única. */
  normalized: string;
  categoryId: ID;
  subcategoryId: ID | null;
}

export type VocabularyInput = Pick<VocabularyTerm, 'term' | 'categoryId' | 'subcategoryId'>;

export type RecurringFrequency = 'week' | 'month' | 'year';

/** v3: gasto que se repite (arriendo, Netflix…). Genera gastos solo cuando el usuario lo confirma. */
export interface RecurringExpense extends Auditable {
  id: ID;
  description: string;
  amount: number;
  categoryId: ID;
  subcategoryId: ID | null;
  accountId: ID;
  paymentMethodId: ID;
  frequency: RecurringFrequency;
  /** Fecha de la próxima ocurrencia pendiente. */
  nextDate: ISODate;
  /** Día del mes de referencia (1–31) para no perder el 31 tras pasar por febrero. */
  anchorDay: number;
  active: boolean;
}

export type RecurringInput = Pick<
  RecurringExpense,
  'description' | 'amount' | 'categoryId' | 'subcategoryId' | 'accountId' | 'paymentMethodId' | 'frequency' | 'nextDate' | 'active'
>;

export interface DateRange {
  start: ISODate;
  end: ISODate;
}

/** Catálogos necesarios para validar o interpretar gastos. */
export interface Catalogs {
  categories: Category[];
  accounts: Account[];
  paymentMethods: PaymentMethod[];
}
