import { expect, test } from '@playwright/test';
import { goTo, openApp } from './helpers';

const EMOJI = /\p{Extended_Pictographic}/u;

test('cuenta Nu: registro rápido "18000 almuerzo NU", filtros, análisis y cuenta usada por defecto', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Registro rápido').fill('18000 almuerzo NU');
  await expect(page.getByTestId('quick-hint')).toContainText('Se guardará');
  await page.locator('.quick-bar-wrap').getByRole('button', { name: 'Guardar' }).click();
  const row = page.getByRole('button', { name: /Editar Almuerzo/ });
  await expect(row).toContainText('Almuerzo · Nu');
  await expect(row).toContainText('18.000');

  // El formulario propone Nu (última cuenta usada) y su método por defecto.
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: 'Nu', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: 'Tarjeta crédito' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');

  // Filtro por cuenta.
  await goTo(page, 'Gastos');
  await page.getByRole('button', { name: 'Filtros' }).click();
  await page.getByLabel('Cuenta').selectOption({ label: 'Nu' });
  await expect(page.getByTestId('results-summary')).toContainText('1 gasto');

  // Análisis por cuenta.
  await goTo(page, 'Análisis');
  await expect(page.locator('.card', { has: page.getByRole('heading', { name: 'Por cuenta' }) })).toContainText('Nu');

  // Persistencia.
  await page.reload();
  await goTo(page, 'Inicio');
  await expect(page.getByRole('button', { name: /Editar Almuerzo/ })).toContainText('Nu');
});

test('la interfaz no muestra emojis como íconos', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Registro rápido').fill('18000 almuerzo NU');
  await page.locator('.quick-bar-wrap').getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('button', { name: /Editar Almuerzo/ })).toBeVisible();
  for (const path of ['./', './#/gastos', './#/analisis', './#/mas', './#/mas/categorias', './#/mas/cuentas', './#/mas/metodos', './#/mas/presupuestos', './#/mas/recurrentes', './#/mas/transferencias', './#/mas/vocabulario', './#/mas/respaldo', './#/nuevo']) {
    await page.goto(path);
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
    const text = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('option')].map((o) => o.textContent).join(' '));
    expect(text.match(EMOJI)?.[0], `emoji en ${path}`).toBeUndefined();
  }
  // Los íconos son SVG (Lucide).
  await page.goto('./#/mas/categorias');
  await expect(page.locator('.entry-icon svg').first()).toBeVisible();
});
