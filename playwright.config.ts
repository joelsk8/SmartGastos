import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** Misma ruta que en GitHub Pages: las pruebas verifican la app tal como se publica. */
const BASE_PATH = '/SmartGastos/';

/**
 * Pruebas E2E contra el build de producción (necesario para el service worker).
 * Usan el Google Chrome instalado en el sistema: no se descargan navegadores.
 */
export default defineConfig({
  testDir: 'e2e',
  // Las de la app instalada usan playwright.android.config.ts.
  testIgnore: 'android/**',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    channel: 'chrome',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    env: { BASE_PATH },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
