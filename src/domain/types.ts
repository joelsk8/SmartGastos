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

/**
 * Tipo de cuenta. `credit` es una tarjeta de crédito: la propia cuenta es el instrumento y su saldo
 * negativo es la deuda. Las demás son dinero propio. (En v5 todas las propias eran `asset`.)
 */
export type AccountKind = 'cash' | 'bank' | 'wallet' | 'credit';

export interface Account extends CatalogEntry {
  /** Método que se preselecciona al elegir esta cuenta (p. ej. Nequi → Pago móvil). */
  defaultPaymentMethodId: ID | null;
  /** v5; v6 distingue efectivo, banco y billetera. */
  kind: AccountKind;
  /**
   * v5: saldo previo a los movimientos registrados (negativo = deuda). El saldo actual siempre
   * se calcula sumando los movimientos (ver domain/ledger). `null` = el usuario no lo ha indicado.
   */
  initialBalance: number | null;
  /** v5: día del mes en que vence el pago (1–31), solo tarjetas de crédito. */
  dueDay: number | null;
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

export type IncomeType = 'salary' | 'freelance' | 'sale' | 'gift' | 'refund' | 'interest' | 'other';

/** v5: dinero recibido. No es un gasto negativo ni cambia los presupuestos. */
export interface Income extends Auditable {
  id: ID;
  amount: number;
  description: string;
  date: ISODate;
  /** Cuenta de destino (nunca una tarjeta de crédito). */
  accountId: ID;
  type: IncomeType | null;
}

export type IncomeInput = Omit<Income, 'id' | 'createdAt' | 'updatedAt'>;

/** v5: pago (parcial o total) de una tarjeta: baja la deuda y el dinero de la cuenta de origen. No es un gasto. */
export interface CardPayment extends Auditable {
  id: ID;
  /** Tarjeta que se paga. */
  cardId: ID;
  /** Cuenta de la que sale el dinero. */
  accountId: ID;
  amount: number;
  date: ISODate;
}

export type CardPaymentInput = Omit<CardPayment, 'id' | 'createdAt' | 'updatedAt'>;

/** v5: dinero que otra persona le debe al usuario. Su estado se deduce de los cobros. */
export interface Receivable extends Auditable {
  id: ID;
  person: string;
  amount: number;
  concept: string;
  date: ISODate;
  /** Cuenta donde se espera recibir el dinero. */
  accountId: ID | null;
  /** Cuenta de la que salió el dinero prestado; `null` si no salió de ninguna (p. ej. una venta fiada). */
  sourceAccountId: ID | null;
}

export type ReceivableInput = Omit<Receivable, 'id' | 'createdAt' | 'updatedAt'>;

/** v5: cobro (parcial o total) de un dinero por cobrar. No es un gasto ni un ingreso nuevo. */
export interface Collection extends Auditable {
  id: ID;
  receivableId: ID;
  accountId: ID;
  amount: number;
  date: ISODate;
}

export type CollectionInput = Omit<Collection, 'id' | 'createdAt' | 'updatedAt'>;

/** v6: dinero que pasa de una cuenta propia a otra. No es un ingreso ni un gasto. */
export interface Transfer extends Auditable {
  id: ID;
  /** Origen y destino: cuentas propias distintas (nunca una tarjeta; eso es un pago). */
  fromAccountId: ID;
  toAccountId: ID;
  amount: number;
  date: ISODate;
  note: string;
}

export type TransferInput = Omit<Transfer, 'id' | 'createdAt' | 'updatedAt'>;

/** Registros que mueven dinero o deuda: con ellos se calcula todo el balance. */
export interface MoneyRecords {
  expenses: Expense[];
  incomes: Income[];
  cardPayments: CardPayment[];
  receivables: Receivable[];
  collections: Collection[];
  transfers: Transfer[];
}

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
