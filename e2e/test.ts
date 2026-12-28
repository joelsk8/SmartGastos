import { test as base } from '@playwright/test';
import { androidTest } from './android/fixture';

export { expect, type Locator, type Page } from '@playwright/test';

/** Las mismas pruebas sirven para la web y para la app instalada en un emulador (`npm run test:android`). */
export const isAndroid = process.env.E2E_TARGET === 'android';
export const test = isAndroid ? androidTest : base;
/** Pruebas que dependen del navegador (IndexedDB o service worker): no aplican a la app. */
export const webTest = isAndroid ? androidTest.skip : base;
