import { defineConfig } from '@playwright/test';

/**
 * E2E sobre la app de Android (build debug) instalada en un emulador encendido: las pruebas de la web
 * que no dependen del navegador más las propias de `e2e/android`.
 */
process.env.E2E_TARGET = 'android';

export default defineConfig({
  testDir: 'e2e',
  testMatch: ['android/*.spec.ts', 'money.spec.ts', 'catalogs.spec.ts', 'expenses.spec.ts', 'phase2.spec.ts', 'phase3.spec.ts'],
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: { timezoneId: 'America/Bogota', trace: 'off' },
});
