import { expect, test } from '@playwright/test';
import { addExpense, goTo, openApp } from './helpers';

const money = (text: string | null) => (text ?? '').replace(/\s/g, ' ');

test('crear un gasto actualiza el resumen y los recientes', async ({ page }) => {
  await openApp(page);
  await expect(page.getByText('¡Bienvenido a SmartGastos!')).toBeVisible();

  await addExpense(page, { amount: '18000', description: 'Almuerzo ejecutivo', category: 'Alimentación', account: 'Nequi' });

  await expect(page.getByText('Gasto guardado')).toBeVisible();
  expect(money(await page.getByTestId('period-total').textContent())).toBe('$ 18.000');
  await expect(page.getByTestId('period-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Editar Almuerzo ejecutivo' })).toBeVisible();
});

test('validaciones impiden guardar un gasto incompleto', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog.getByText('Ingresa un valor mayor a cero')).toBeVisible();
  await expect(dialog.getByText('Escribe una descripción')).toBeVisible();
  await expect(dialog.getByText('Selecciona una categoría')).toBeVisible();
});

test('registro rápido incompleto precarga el formulario', async ({ page }) => {
  await openApp(page);
  // Sin método: Bancolombia no tiene método por defecto → se completa en el formulario.
  await page.getByLabel('Registro rápido').fill('18000 almuerzo bancolombia');
  await page.getByRole('button', { name: 'Registrar', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog.locator('input[name="amount"]')).toHaveValue('18.000');
  await expect(dialog.locator('input[name="description"]')).toHaveValue('Almuerzo');
  await expect(dialog.getByRole('radio', { name: 'Alimentación' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radio', { name: 'Bancolombia' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('period-count')).toHaveText('1');
});

test('editar y eliminar un gasto desde el historial', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '50000', description: 'Gasolina', category: 'Transporte' });
  await goTo(page, 'Gastos');

  await page.getByRole('button', { name: 'Editar Gasolina' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar gasto' });
  await dialog.locator('input[name="amount"]').fill('65000');
  await dialog.locator('input[name="description"]').fill('Gasolina tanqueo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Gasto actualizado')).toBeVisible();
  expect(money(await page.getByTestId('results-summary').textContent())).toBe('1 gasto · $ 65.000');

  await page.getByRole('button', { name: 'Editar Gasolina tanqueo' }).click();
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('dialog', { name: 'Eliminar gasto' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Gasto eliminado')).toBeVisible();
  expect(money(await page.getByTestId('results-summary').textContent())).toBe('0 gastos · $ 0');
});

test('los datos persisten al recargar la aplicación', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '12500', description: 'Medicamentos', category: 'Salud' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Editar Medicamentos' })).toBeVisible();
  expect(money(await page.getByTestId('period-total').textContent())).toBe('$ 12.500');
});

test('búsqueda, filtros y ordenamiento del historial', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '5000', description: 'Café', category: 'Alimentación' });
  await addExpense(page, { amount: '40000', description: 'Taxi aeropuerto', category: 'Transporte' });
  await addExpense(page, { amount: '20000', description: 'Libro', category: 'Educación' });
  await goTo(page, 'Gastos');

  await page.getByLabel('Buscar gastos').fill('taxi');
  await expect(page.getByTestId('results-summary')).toContainText('1 gasto');
  await page.getByLabel('Buscar gastos').fill('');

  await page.getByRole('button', { name: 'Filtros' }).click();
  await page.getByLabel('Categoría').selectOption({ label: '📚 Educación' });
  await expect(page.getByTestId('results-summary')).toContainText('1 gasto');
  await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
  await expect(page.getByTestId('results-summary')).toContainText('3 gastos');

  await page.getByLabel('Ordenar por').selectOption('amount-desc');
  const rows = page.locator('.expense-desc');
  await expect(rows).toHaveText(['Taxi aeropuerto', 'Libro', 'Café']);
});

test('el dashboard y el análisis muestran indicadores', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '30000', description: 'Mercado', category: 'Alimentación' });
  await addExpense(page, { amount: '90000', description: 'Zapatos', category: 'Ropa' });
  await expect(page.getByText('Gasto máximo')).toBeVisible();
  await expect(page.locator('.stat-card').filter({ hasText: 'Mayor categoría' })).toContainText('Ropa');
  await expect(page.getByRole('heading', { name: 'Evolución' })).toBeVisible();

  await goTo(page, 'Análisis');
  await expect(page.getByRole('heading', { name: 'Ranking de categorías' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Distribución por categoría/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Por cuenta' })).toBeVisible();
});
