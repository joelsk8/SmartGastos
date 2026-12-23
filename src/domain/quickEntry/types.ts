import type { Catalogs, ID, ISODate, TimeOfDay } from '../types';

/**
 * Resultado de interpretar una entrada de texto libre como
 * "18000 almuerzo nequi". Solo incluye los campos que se reconocieron;
 * el formulario completa el resto con sus valores por defecto.
 */
export interface QuickEntryResult {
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

export interface QuickEntryContext extends Catalogs {
  /** Fecha de referencia para expresiones relativas ("ayer"). */
  now: Date;
}

/**
 * Contrato del intérprete de registro rápido. La Fase 1 usa un intérprete
 * básico por coincidencias exactas; la Fase 2 lo sustituirá por un motor más
 * completo sin cambiar a los consumidores.
 */
export interface QuickEntryParser {
  parse(text: string, context: QuickEntryContext): QuickEntryResult;
}
