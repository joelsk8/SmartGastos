import { expect } from '@playwright/test';
import { addExpense, addIncome, expectMoney, goTo, openApp, setBalance } from '../helpers';
import { adb, APP_ID, kill, launch, resumed, shell, until } from './device';
import { androidTest as test } from './fixture';

test('guarda en SQLite: los datos siguen al cerrar la app a la fuerza y no usa IndexedDB ni service worker', async ({ page }) => {
  await openApp(page);
  await setBalance(page, 'Nequi', '100000');
  await addIncome(page, { amount: '50000', description: 'Venta 🍕 "O\'Brien"', account: 'Nequi' });
  await goTo(page, 'Inicio');
  await addExpense(page, { amount: '20000', description: 'Almuerzo', category: 'Alimentación', account: 'Nequi' });
  expect(await page.evaluate(async () => [(await indexedDB.databases()).length, (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0])).toEqual([0, 0]);
  expect(shell(`run-as ${APP_ID} ls databases`)).toContain('smartgastosSQLite.db');

  kill();
  const again = await launch();
  await expectMoney(again.page, 'available', '$ 130.000');
  await expect(again.page.getByRole('button', { name: 'Editar Almuerzo' })).toBeVisible();
  await again.browser.close();
});

test('botón Atrás: cierra la hoja, vuelve a la pantalla anterior y deja la app en segundo plano', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Más');
  await page.getByRole('link', { name: /Cuentas/ }).click();
  await page.getByRole('button', { name: 'Nueva' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva cuenta' });
  await expect(dialog).toBeVisible();
  const back = () => shell('input keyevent BACK');
  // El primer Atrás puede cerrar solo el teclado.
  await expect(async () => {
    back();
    await expect(dialog).toBeHidden({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole('heading', { name: 'Cuentas' })).toBeVisible();
  back();
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
  back();
  await expect(page.getByRole('textbox', { name: 'Registro rápido' })).toBeVisible();
  back();
  await until('app en segundo plano', () => !resumed());
  expect(shell(`pidof ${APP_ID}`)).not.toBe('');
});

test('ninguna pantalla se sale del ancho ni queda bajo la barra de estado', async ({ page }) => {
  await openApp(page);
  for (const path of ['', 'gastos', 'analisis', 'mas', 'mas/ingresos', 'mas/transferencias', 'mas/tarjetas', 'mas/por-cobrar', 'mas/presupuestos', 'mas/recurrentes', 'mas/vocabulario', 'mas/categorias', 'mas/cuentas', 'mas/metodos', 'mas/respaldo']) {
    await page.goto(`./#/${path}`);
    await expect(page.locator('.screen')).toBeVisible();
    const box = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      top: document.querySelector('.screen')!.getBoundingClientRect().top,
      bottom: innerHeight - document.querySelector('.bottom-nav')!.getBoundingClientRect().bottom,
    }));
    expect(box.overflow, path).toBeLessThanOrEqual(0);
    // Con barra de estado o cámara, la pantalla empieza más abajo que en la web (14 px).
    expect(box.top, path).toBeGreaterThan(24);
    expect(box.bottom, path).toBeGreaterThan(10);
  }
});

test('sin permisos de internet ni copias en la nube', async () => {
  const info = adb('shell', 'dumpsys', 'package', APP_ID).toString();
  expect(info).not.toContain('android.permission.INTERNET');
  expect(info).not.toMatch(/ALLOW_BACKUP/);
});
