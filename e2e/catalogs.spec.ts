import { expect, test } from '@playwright/test';
import { addExpense, goTo, openApp } from './helpers';

test('administrar categorías y subcategorías', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Más');
  await page.getByRole('link', { name: /Categorías/ }).click();
  await expect(page.getByRole('button', { name: /Alimentación/ })).toBeVisible();
  await expect(page.locator('.entry-row')).toHaveCount(13);

  await page.getByRole('button', { name: 'Nueva' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva categoría' });
  await dialog.locator('input[name="name"]').fill('Viajes');
  await page.getByRole('button', { name: 'Crear' }).click();

  const edit = page.getByRole('dialog', { name: 'Editar categoría' });
  await expect(edit).toBeVisible();
  await edit.getByLabel('Nueva subcategoría').fill('Hoteles');
  await edit.getByRole('button', { name: 'Agregar' }).click();
  await expect(edit.getByText('Hoteles')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Viajes/ })).toBeVisible();

  // La nueva categoría está disponible al registrar.
  await addExpense(page, { amount: '200000', description: 'Hotel Cartagena', category: 'Viajes' });
});

test('una categoría en uso se archiva en lugar de eliminarse', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '15000', description: 'Concentrado', category: 'Mascotas' });
  await page.goto('./#/mas/categorias');
  await page.getByRole('button', { name: /Mascotas/ }).click();
  await page.getByRole('button', { name: 'Eliminar categoría' }).click();
  const confirm = page.getByRole('dialog', { name: 'No se puede eliminar' });
  await expect(confirm).toContainText('1 registro asociado');
  await confirm.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByRole('heading', { name: 'Archivadas' })).toBeVisible();

  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  await expect(page.getByRole('dialog', { name: 'Nuevo gasto' }).getByRole('radio', { name: 'Mascotas' })).toHaveCount(0);
});

test('administrar cuentas', async ({ page }) => {
  await openApp(page, './#/mas/cuentas');
  await expect(page.locator('.entry-row')).toHaveCount(7);
  await expect(page.locator('.entry-name', { hasText: /^Nu$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Nueva' }).click();
  await page.getByRole('dialog', { name: 'Nueva cuenta' }).locator('input[name="name"]').fill('Lulo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('.entry-name', { hasText: /^Lulo$/ })).toBeVisible();

  // Duplicado
  await page.getByRole('button', { name: 'Nueva' }).click();
  await page.getByRole('dialog', { name: 'Nueva cuenta' }).locator('input[name="name"]').fill('nequi');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Ya existe un elemento con ese nombre')).toBeVisible();
  await page.keyboard.press('Escape');

  // Eliminar una cuenta sin uso
  await page.locator('.entry-row').filter({ has: page.locator('.entry-name', { hasText: /^Lulo$/ }) }).click();
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('dialog', { name: 'Eliminar' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.locator('.entry-row')).toHaveCount(7);
});

test('administrar métodos de pago', async ({ page }) => {
  await openApp(page, './#/mas/metodos');
  await expect(page.locator('.entry-row')).toHaveCount(7);
  await page.locator('.entry-row', { hasText: 'PSE' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar método de pago' });
  await dialog.locator('input[name="name"]').fill('PSE / Botón');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('.entry-name', { hasText: 'PSE / Botón' })).toBeVisible();

  await page.locator('.entry-row', { hasText: 'Otro' }).click();
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByRole('heading', { name: 'Archivados' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.entry-name', { hasText: 'PSE / Botón' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Archivados' })).toBeVisible();
});

test('exportar e importar respaldo JSON', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '7000', description: 'Respaldo prueba', category: 'Otros' });
  await page.goto('./#/mas/respaldo');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^smartgastos-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();

  // Se agrega otro gasto y luego se restaura el respaldo: debe desaparecer.
  await addExpense(page, { amount: '1000', description: 'Posterior', category: 'Otros' });
  await page.getByTestId('import-input').setInputFiles(path);
  await page.getByRole('dialog', { name: 'Importar respaldo' }).getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Importados 1 gastos')).toBeVisible();
  await goTo(page, 'Gastos');
  await expect(page.getByRole('button', { name: 'Editar Respaldo prueba' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Posterior' })).toHaveCount(0);
});
