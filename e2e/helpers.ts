import { expect, type Locator, type Page } from '@playwright/test';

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

/** Texto con espacios normales: Intl usa espacios duros entre `$` y el valor. */
export const money = (text: string | null) => (text ?? '').replace(/\s/g, ' ');

export async function expectMoney(page: Page, testId: string, value: string) {
  await expect.poll(async () => money(await page.getByTestId(testId).textContent())).toBe(value);
}

/** Indica el saldo (o la deuda, en una tarjeta) actual de una cuenta existente. */
export async function setBalance(page: Page, account: string, value: string) {
  await page.goto('./#/mas/cuentas');
  await page.locator('.wallet-card').filter({ has: page.getByText(account, { exact: true }) }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar cuenta' });
  await dialog.locator('input[name="money"]').fill(value);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}

/** Selecciona una cuenta por nombre: la opción puede incluir su saldo ("Nequi · $ 10.000"). */
export async function pickAccount(select: Locator, account: string) {
  const value = await select.locator('option').filter({ hasText: new RegExp(`^${account}( ·|$)`) }).getAttribute('value');
  await select.selectOption(value);
}

export async function addIncome(page: Page, i: { amount: string; description: string; account: string }) {
  await page.goto('./#/mas/ingresos');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo ingreso' });
  await dialog.locator('input[name="amount"]').fill(i.amount);
  await dialog.getByLabel('Descripción').fill(i.description);
  await pickAccount(dialog.getByLabel('Cuenta de destino'), i.account);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}

export async function addTransfer(page: Page, t: { amount: string; from: string; to: string; note?: string }) {
  await page.goto('./#/mas/transferencias');
  await page.getByRole('button', { name: 'Nueva' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva transferencia' });
  await dialog.locator('input[name="amount"]').fill(t.amount);
  await pickAccount(dialog.getByLabel('Cuenta de origen'), t.from);
  await pickAccount(dialog.getByLabel('Cuenta de destino'), t.to);
  if (t.note) await dialog.getByLabel('Nota (opcional)').fill(t.note);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}

export async function addReceivable(page: Page, r: { amount: string; person: string; concept: string; account?: string; source?: string }) {
  await page.goto('./#/mas/por-cobrar');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo por cobrar' });
  await dialog.locator('input[name="amount"]').fill(r.amount);
  await dialog.getByLabel('Persona').fill(r.person);
  await dialog.getByLabel('Motivo').fill(r.concept);
  if (r.account) await pickAccount(dialog.getByLabel('Cuenta donde esperas recibirlo'), r.account);
  if (r.source) await pickAccount(dialog.getByLabel(/De qué cuenta salió/), r.source);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}
