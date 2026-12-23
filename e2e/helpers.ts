import { expect, type Page } from '@playwright/test';

export interface NewExpense {
  amount: string;
  description: string;
  category: string;
  account?: string;
  method?: string;
  /** YYYY-MM-DD */
  date?: string;
}

export async function openApp(page: Page, path = './') {
  await page.goto(path);
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
}

export async function addExpense(page: Page, e: NewExpense) {
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="amount"]').fill(e.amount);
  await dialog.locator('input[name="description"]').fill(e.description);
  await dialog.getByRole('radiogroup', { name: 'Categoría', exact: true }).getByRole('radio', { name: e.category }).click();
  if (e.account) await dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: e.account }).click();
  if (e.method) await dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: e.method }).click();
  if (e.date) await dialog.locator('input[name="date"]').fill(e.date);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function goTo(page: Page, tab: 'Inicio' | 'Gastos' | 'Análisis' | 'Más') {
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: tab }).click();
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Fecha local de hoy y del mismo día (o anterior) del mes pasado, en YYYY-MM-DD. */
export function testDates() {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastDayPrev = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  prev.setDate(Math.min(now.getDate(), lastDayPrev));
  return { today: iso(now), sameDayLastMonth: iso(prev) };
}