import type { ID } from '../domain/types';
import type { AppDB } from './db';

/** Últimos valores usados al registrar, para precargar el formulario. */
export interface LastUsed {
  accountId: ID | null;
  paymentMethodId: ID | null;
}

const LAST_USED_KEY = 'lastUsed';

export class SettingsRepository {
  constructor(private readonly db: AppDB) {}

  async getLastUsed(): Promise<LastUsed> {
    const value = (await this.db.get('meta', LAST_USED_KEY)) as Partial<LastUsed> | undefined;
    return { accountId: value?.accountId ?? null, paymentMethodId: value?.paymentMethodId ?? null };
  }

  async setLastUsed(value: LastUsed): Promise<void> {
    await this.db.put('meta', value, LAST_USED_KEY);
  }
}
