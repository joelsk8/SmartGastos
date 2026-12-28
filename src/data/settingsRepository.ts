import type { CsvSeparator } from '../domain/csv';
import type { ID } from '../domain/types';
import type { AppDB } from './storage';

/** Últimos valores usados al registrar, para precargar el formulario. */
export interface LastUsed {
  accountId: ID | null;
  paymentMethodId: ID | null;
}

const LAST_USED_KEY = 'lastUsed';
const CSV_SEPARATOR_KEY = 'csvSeparator';

export class SettingsRepository {
  constructor(private readonly db: AppDB) {}

  async getLastUsed(): Promise<LastUsed> {
    const value = (await this.db.get('meta', LAST_USED_KEY)) as Partial<LastUsed> | undefined;
    return { accountId: value?.accountId ?? null, paymentMethodId: value?.paymentMethodId ?? null };
  }

  async setLastUsed(value: LastUsed): Promise<void> {
    await this.db.put('meta', value, LAST_USED_KEY);
  }

  /** Separador preferido para exportar CSV (por defecto ;, el de Excel en español). */
  async getCsvSeparator(): Promise<CsvSeparator> {
    return (await this.db.get('meta', CSV_SEPARATOR_KEY)) === ',' ? ',' : ';';
  }

  async setCsvSeparator(value: CsvSeparator): Promise<void> {
    await this.db.put('meta', value, CSV_SEPARATOR_KEY);
  }
}
