import { BasicQuickEntryParser } from './basicParser';
import type { QuickEntryParser } from './types';

export type { QuickEntryContext, QuickEntryParser, QuickEntryResult } from './types';

/**
 * Intérprete activo de la aplicación. Para la Fase 2 basta con sustituir
 * esta instancia por la implementación del motor inteligente.
 */
export const quickEntryParser: QuickEntryParser = new BasicQuickEntryParser();
