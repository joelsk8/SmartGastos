import type { Catalogs, ID, ISODate, TimeOfDay, VocabularyTerm } from '../types';

/** Campos de un gasto que el intérprete puede completar. */
export interface QuickEntryFields {
  amount?: number;
  description?: string;
  categoryId?: ID;
  subcategoryId?: ID | null;
  accountId?: ID;
  paymentMethodId?: ID;
  date?: ISODate;
  time?: TimeOfDay;
  note?: string;
}

export type QuickEntryField = 'amount' | 'date' | 'category' | 'account' | 'paymentMethod';

/** Algo que se reconoció en el texto. */
export interface QuickEntryMatch {
  field: QuickEntryField;
  /** Fragmento del texto original que produjo el valor ('' si se dedujo). */
  text: string;
  /** Valor legible: "$ 18.000", "Alimentación › Almuerzo", "Nequi". */
  label: string;
  /**
   * `false` si el valor se aproximó (error de tipeo, nombre parcial) o se
   * dedujo (método por defecto de la cuenta): conviene que el usuario lo revise.
   */
  certain: boolean;
}

export interface QuickEntryOption {
  label: string;
  /** Campos que se aplican al elegir esta opción. */
  patch: QuickEntryFields;
}

/** Un fragmento admite varias interpretaciones: se pregunta en lugar de adivinar. */
export interface QuickEntryAmbiguity {
  field: QuickEntryField;
  text: string;
  options: QuickEntryOption[];
}

/**
 * Resultado de interpretar una entrada de texto libre como
 * "18000 almuerzo nequi". Solo incluye los campos reconocidos sin ambigüedad;
 * el formulario completa el resto con sus valores por defecto.
 */
export interface QuickEntryResult extends QuickEntryFields {
  matches: QuickEntryMatch[];
  ambiguities: QuickEntryAmbiguity[];
}

export interface QuickEntryContext extends Catalogs {
  /** Fecha de referencia para expresiones relativas ("ayer"). */
  now: Date;
  /** Palabras enseñadas por el usuario; tienen prioridad sobre el vocabulario incluido. */
  vocabulary?: readonly VocabularyTerm[];
}

/**
 * Contrato del intérprete de registro rápido. Los consumidores (formulario,
 * registro directo desde Inicio) solo dependen de esta interfaz.
 */
export interface QuickEntryParser {
  parse(text: string, context: QuickEntryContext): QuickEntryResult;
}
