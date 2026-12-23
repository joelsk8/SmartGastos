import { expect, type Page } from '@playwright/test';

export interface NewExpense {
  amount: string;
  description: string;
  category: string;
  account?: string;
  method?: string;
}

export async function openApp(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
}

export async function addExpense(page: Page, e: NewExpense) {
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="amount"]').fill(e.amount);
  await dialog.locator('input[name="description"]').fill(e.description);
  await dialog.getByRole('radiogroup', { name: 'Categoría' }).getByRole('radio', { name: e.category }).click();
  if (e.account) await dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: e.account }).click();
  if (e.method) await dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: e.method }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}

export async function goTo(page: Page, tab: 'Inicio' | 'Gastos' | 'Análisis' | 'Más') {
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: tab }).click();
}
