import { expect, test } from '@playwright/test';
import { addExpense, openApp } from './helpers';

test('manifest válido e íconos disponibles', async ({ page, request }) => {
  await openApp(page);
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: 'SmartGastos', display: 'standalone', start_url: '/' });
  for (const icon of manifest.icons as Array<{ src: string }>) {
    const res = await request.get(icon.src);
    expect(res.ok(), icon.src).toBe(true);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
});

test('funciona sin conexión después de la primera carga', async ({ page, context }) => {
  await openApp(page);
  // Espera a que el service worker controle la página (clientsClaim).
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await addExpense(page, { amount: '9000', description: 'Antes de offline', category: 'Otros' });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Antes de offline' })).toBeVisible();

  // También se puede registrar sin conexión.
  await addExpense(page, { amount: '3000', description: 'Sin conexión', category: 'Otros' });
  await expect(page.getByRole('button', { name: 'Editar Sin conexión' })).toBeVisible();
  // Las demás pantallas también funcionan sin red.
  await page.goto('/#/mas/presupuestos');
  await expect(page.getByRole('heading', { name: 'Presupuestos' })).toBeVisible();
  await page.goto('/#/analisis');
  await expect(page.getByRole('heading', { name: 'Ranking de categorías' })).toBeVisible();
  await page.goto('/#/mas/recurrentes');
  await expect(page.getByRole('heading', { name: 'Gastos recurrentes' })).toBeVisible();
  await page.goto('/#/mas/vocabulario');
  await expect(page.getByRole('heading', { name: 'Vocabulario' })).toBeVisible();
  await context.setOffline(false);
});

test('diseño responsive: navegación inferior y sin desbordamiento horizontal', async ({ page }) => {
  await openApp(page);
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  const fab = page.getByRole('button', { name: 'Agregar gasto' });
  await expect(fab).toBeVisible();
  for (const tab of ['Inicio', 'Gastos', 'Análisis', 'Más']) await expect(nav.getByRole('link', { name: tab })).toBeVisible();

  const box = await nav.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);

  for (const path of ['/', '/#/gastos', '/#/analisis', '/#/mas', '/#/mas/categorias', '/#/mas/presupuestos', '/#/mas/cuentas', '/#/mas/recurrentes', '/#/mas/vocabulario', '/#/mas/respaldo']) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `desbordamiento en ${path}`).toBeLessThanOrEqual(0);
  }

  // El formulario de gasto cabe en la pantalla y el botón Guardar es visible.
  await fab.click();
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeInViewport();
});

test('acceso directo del manifest abre el formulario', async ({ page }) => {
  await openApp(page, '/#/nuevo');
  await expect(page.getByRole('dialog', { name: 'Nuevo gasto' })).toBeVisible();
});
