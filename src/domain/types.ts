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
  /** Emoji que representa la categoría. */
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

export type Account = CatalogEntry;
export type PaymentMethod = CatalogEntry;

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
}

/** Datos editables de un gasto (sin metadatos). */
export type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;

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
