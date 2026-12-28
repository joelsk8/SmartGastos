import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Ruta pública donde se sirve la app. En desarrollo es la raíz; para GitHub Pages
 * el workflow define BASE_PATH=/<repositorio>/. Siempre termina en "/".
 */
const base = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace(/\/+$/, '/');

export default defineConfig(({ mode }) => {
  /** `--mode native`: la app que Capacitor empaqueta para Android e iOS (sin PWA ni service worker). */
  const native = mode === 'native';
  return {
    base: native ? '/' : base,
    resolve: { alias: { '@platform': fileURLToPath(new URL(`./src/platform/${native ? 'native' : 'web'}.ts`, import.meta.url)) } },
    build: { outDir: native ? 'dist-native' : 'dist' },
    define: {
      __APP_VERSION__: JSON.stringify(version),
    },
    plugins: [
      react(),
      !native && VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'SmartGastos',
          short_name: 'SmartGastos',
          description: 'Registra y analiza tus gastos personales, sin conexión.',
          lang: 'es-CO',
          id: base,
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#e9f2ec',
          theme_color: '#0f766e',
          icons: [
            { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
            { src: `${base}icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [{ name: 'Nuevo gasto', short_name: 'Nuevo', url: `${base}#/nuevo` }],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
          navigateFallback: `${base}index.html`,
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    test: {
      environment: 'node',
      projects: [
        { extends: true, test: { name: 'unit', include: ['src/**/*.test.ts'] } },
        // Las mismas pruebas de repositorios, ahora sobre SQLite.
        { extends: true, test: { name: 'sqlite', include: ['src/data/repositories.test.ts', 'src/data/money.test.ts'], env: { TEST_ENGINE: 'sqlite' } } },
      ],
    },
  };
});
