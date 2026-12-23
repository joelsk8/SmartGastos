import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addExpense, goTo, openApp, testDates } from './helpers';

async function addTerm(page: Page, term: string, categoryId: string, subcategoryId?: string) {
  await page.goto('./#/mas/vocabulario');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  const sheet = page.getByRole('dialog', { name: 'Nueva palabra' });
  await sheet.getByLabel('Palabra o expresión').fill(term);
  await sheet.getByLabel('Categoría', { exact: true }).selectOption(categoryId);
  if (subcategoryId) await sheet.getByLabel('Subcategoría (opcional)').selectOption(subcategoryId);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(sheet).toBeHidden();
}

interface RecurringData {
  description: string;
  amount: string;
  categoryId: string;
  nextDate: string;
  frequency?: 'Semanal' | 'Mensual' | 'Anual';
}

async function addRecurring(page: Page, r: RecurringData) {
  await page.goto('./#/mas/recurrentes');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  const sheet = page.getByRole('dialog', { name: 'Nuevo recurrente' });
  await sheet.getByLabel('Descripción').fill(r.description);
  await sheet.locator('input[name="amount"]').fill(r.amount);
  if (r.frequency) await sheet.getByRole('radio', { name: r.frequency }).click();
  await sheet.getByLabel('Próximo pago').fill(r.nextDate);
  await sheet.getByLabel('Categoría', { exact: true }).selectOption(r.categoryId);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(sheet).toBeHidden();
}

const quickSave = async (page: Page, text: string) => {
  await page.getByLabel('Registro rápido').fill(text);
  await expect(page.getByTestId('quick-hint')).toContainText('Se guardará');
  await page.locator('.quick-bar-wrap').getByRole('button', { name: 'Guardar' }).click();
};

test.describe('vocabulario personal', () => {
  test('agregar, usar en el registro rápido, persistir, editar y eliminar', async ({ page }) => {
    await openApp(page, './#/mas/vocabulario');
    await expect(page.getByText('Aún no tienes palabras propias')).toBeVisible();

    // Conflicto: "nequi" ya es una cuenta.
    await page.getByRole('button', { name: 'Nuevo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Nueva palabra' });
    await sheet.getByLabel('Palabra o expresión').fill('nequi');
    await sheet.getByLabel('Categoría', { exact: true }).selectOption('cat-otros');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(sheet.getByText('“nequi” ya identifica la cuenta Nequi')).toBeVisible();
    await expect(sheet.getByLabel('Palabra o expresión')).toHaveAttribute('aria-invalid', 'true');

    // Término válido con vista previa en vivo.
    await sheet.getByLabel('Palabra o expresión').fill('guandolo');
    await sheet.getByLabel('Categoría', { exact: true }).selectOption('cat-alimentacion');
    await sheet.getByLabel('Subcategoría (opcional)').selectOption('cat-alimentacion--cafe-y-snacks');
    await expect(sheet.getByTestId('vocab-example')).toContainText('“12000 guandolo” → Alimentación › Café y snacks');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Palabra agregada')).toBeVisible();

    await goTo(page, 'Inicio');
    await quickSave(page, '12000 Guandolo nequi');
    await expect(page.getByRole('button', { name: /Editar Guandolo/ })).toContainText('Café y snacks · Nequi');

    // Persistencia tras recargar.
    await page.goto('./#/mas/vocabulario');
    await page.reload();
    await expect(page.getByRole('list', { name: 'Palabras propias' })).toContainText('→ Alimentación › Café y snacks');

    // Editar.
    await page.getByRole('button', { name: /Editar “guandolo”/ }).click();
    const edit = page.getByRole('dialog', { name: 'Editar palabra' });
    await edit.getByLabel('Categoría', { exact: true }).selectOption('cat-entretenimiento');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Palabras propias' })).toContainText('→ Entretenimiento');

    // Eliminar con confirmación.
    await page.getByRole('button', { name: /Editar “guandolo”/ }).click();
    await page.getByRole('button', { name: 'Eliminar palabra' }).click();
    await page.getByRole('dialog', { name: 'Eliminar palabra' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Aún no tienes palabras propias')).toBeVisible();
  });

  test('aprende de una corrección hecha en el formulario', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Registro rápido').fill('15000 chuspa nequi');
    await expect(page.getByTestId('quick-hint')).not.toContainText('Se guardará');
    await page.getByRole('button', { name: 'Registrar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await dialog.getByRole('radiogroup', { name: 'Categoría', exact: true }).getByRole('radio', { name: 'Compras' }).click();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByText('¿Recordar “chuspa” como Compras?')).toBeVisible();
    await page.getByRole('button', { name: 'Recordar' }).click();
    await expect(page.getByText('Aprendido: “chuspa” → Compras')).toBeVisible();

    // La próxima vez se reconoce sola y se guarda directo.
    await quickSave(page, '9000 chuspa efectivo');
    await expect(page.getByTestId('period-count')).toHaveText('2');
  });
});

test.describe('gastos recurrentes', () => {
  test('pendiente en Inicio, registrar sin duplicar, origen visible y persistencia', async ({ page }) => {
    const { today } = testDates();
    await openApp(page, './#/mas/recurrentes');
    await expect(page.getByText('Aún no tienes gastos recurrentes')).toBeVisible();
    await addRecurring(page, { description: 'Arriendo', amount: '1200000', categoryId: 'cat-hogar', nextDate: today });
    await expect(page.getByText('Gasto recurrente creado')).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar Arriendo/ })).toContainText('Vence hoy');

    await goTo(page, 'Inicio');
    const pending = page.getByTestId('pending-recurring');
    await expect(pending).toContainText('Arriendo');
    await expect(page.getByRole('heading', { name: 'Pagos recurrentes pendientes (1)' })).toBeVisible();
    // Doble toque: solo se registra una vez.
    await pending.getByRole('button', { name: 'Registrar Arriendo' }).dblclick();
    await expect(page.getByText(/“Arriendo” registrado/)).toBeVisible();
    await expect(pending).toBeHidden();
    await expect(page.getByTestId('period-count')).toHaveText('1');

    const row = page.getByRole('button', { name: /Editar Arriendo/ });
    await expect(row).toContainText('(recurrente)');
    await row.click();
    await expect(page.getByTestId('recurring-origin')).toContainText('Generado desde el gasto recurrente “Arriendo”');
    await page.keyboard.press('Escape');

    await page.reload();
    await expect(page.getByTestId('period-count')).toHaveText('1');
    await page.goto('./#/mas/recurrentes');
    await expect(page.getByRole('button', { name: /Editar Arriendo/ })).toContainText('Mensual');
    await expect(page.getByRole('button', { name: /Editar Arriendo/ })).not.toContainText('Vence hoy');
  });

  test('omitir, editar, desactivar y eliminar', async ({ page }) => {
    const { sameDayLastMonth } = testDates();
    await openApp(page);
    await addRecurring(page, { description: 'Gimnasio', amount: '90000', categoryId: 'cat-salud', nextDate: sameDayLastMonth });
    await expect(page.getByRole('button', { name: /Editar Gimnasio/ })).toContainText(/Vencido|pendientes/);

    await page.getByRole('button', { name: 'Omitir Gimnasio' }).first().click();
    await page.getByRole('dialog', { name: 'Omitir este pago' }).getByRole('button', { name: 'Omitir' }).click();
    await expect(page.getByText('Pago omitido')).toBeVisible();

    await page.getByRole('button', { name: /Editar Gimnasio/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Editar recurrente' });
    await sheet.locator('input[name="amount"]').fill('95000');
    await sheet.getByText('Activo', { exact: true }).click();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Desactivados' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar Gimnasio/ })).toContainText('95.000');
    // Desactivado: no aparece como pendiente en Inicio.
    await goTo(page, 'Inicio');
    await expect(page.getByTestId('pending-recurring')).toHaveCount(0);

    await page.goto('./#/mas/recurrentes');
    await page.getByRole('button', { name: /Editar Gimnasio/ }).click();
    await page.getByRole('button', { name: 'Eliminar recurrente' }).click();
    await page.getByRole('dialog', { name: 'Eliminar gasto recurrente' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Aún no tienes gastos recurrentes')).toBeVisible();
    expect(await page.getByText('Gimnasio').count()).toBe(0);
  });
});

test.describe('exportación CSV', () => {
  test('respeta los filtros del historial y abre bien en hojas de cálculo', async ({ page }) => {
    await openApp(page);
    await addExpense(page, { amount: '18000', description: 'Almuerzo; con "Ana"', category: 'Alimentación' });
    await addExpense(page, { amount: '45000', description: 'Gasolina', category: 'Transporte' });
    await addExpense(page, { amount: '7000', description: '=Café', category: 'Alimentación' });

    await page.goto('./#/gastos?categoria=cat-alimentacion');
    await expect(page.getByTestId('results-summary')).toContainText('2 gastos');
    await page.getByRole('button', { name: /CSV/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Exportar CSV' });
    await expect(sheet.getByTestId('csv-scope')).toContainText('filtros actuales');
    await expect(sheet.getByTestId('csv-scope')).toContainText('2 gastos');
    const downloadPromise = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Descargar CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^smartgastos-gastos-.*\.csv$/);
    const csv = await readFile((await download.path())!, 'utf8');

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('Fecha;Hora;Valor;Descripción;Categoría;Subcategoría;Cuenta;Método de pago;Nota;Recurrente');
    expect(lines).toHaveLength(3);
    expect(csv).toContain(';7000;\'=Café;Alimentación;');
    expect(csv).toContain(';18000;"Almuerzo; con ""Ana""";Alimentación;');
    expect(csv).not.toContain('Gasolina');
  });

  test('desde Respaldo exporta todos los gastos con el separador elegido (se recuerda)', async ({ page }) => {
    await openApp(page);
    await addExpense(page, { amount: '18000', description: 'Almuerzo', category: 'Alimentación' });
    await addExpense(page, { amount: '45000', description: 'Gasolina', category: 'Transporte' });
    await page.goto('./#/mas/respaldo');
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    const sheet = page.getByRole('dialog', { name: 'Exportar CSV' });
    await sheet.getByRole('radio', { name: /Coma/ }).click();
    const downloadPromise = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Descargar CSV' }).click();
    const csv = await readFile((await (await downloadPromise).path())!, 'utf8');
    expect(csv.slice(1).trim().split('\r\n')).toHaveLength(3);
    expect(csv).toContain('Fecha,Hora,Valor');

    await page.reload();
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    await expect(page.getByRole('dialog', { name: 'Exportar CSV' }).getByRole('radio', { name: /Coma/ })).toHaveAttribute('aria-checked', 'true');
  });
});

test('el respaldo JSON incluye vocabulario y recurrentes', async ({ page }) => {
  const { today } = testDates();
  await openApp(page);
  await addTerm(page, 'guandolo', 'cat-alimentacion');
  await addRecurring(page, { description: 'Internet', amount: '95000', categoryId: 'cat-hogar', nextDate: today });

  await page.goto('./#/mas/respaldo');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar JSON' }).click();
  const path = (await (await downloadPromise).path())!;
  const json = JSON.parse(await readFile(path, 'utf8'));
  expect(json.schemaVersion).toBe(3);
  expect(json.data.vocabulary).toHaveLength(1);
  expect(json.data.recurring).toHaveLength(1);

  // Borrar ambos y restaurar.
  await page.goto('./#/mas/vocabulario');
  await page.getByRole('button', { name: /Editar “guandolo”/ }).click();
  await page.getByRole('button', { name: 'Eliminar palabra' }).click();
  await page.getByRole('dialog', { name: 'Eliminar palabra' }).getByRole('button', { name: 'Eliminar' }).click();
  await page.goto('./#/mas/recurrentes');
  await page.getByRole('button', { name: /Editar Internet/ }).click();
  await page.getByRole('button', { name: 'Eliminar recurrente' }).click();
  await page.getByRole('dialog', { name: 'Eliminar gasto recurrente' }).getByRole('button', { name: 'Eliminar' }).click();

  await page.goto('./#/mas/respaldo');
  await page.getByTestId('import-input').setInputFiles(path);
  await page.getByRole('dialog', { name: 'Importar respaldo' }).getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText(/Importados/)).toBeVisible();
  await page.goto('./#/mas/vocabulario');
  await expect(page.getByRole('list', { name: 'Palabras propias' })).toContainText('guandolo');
  await page.goto('./#/mas/recurrentes');
  await expect(page.getByRole('button', { name: /Editar Internet/ })).toBeVisible();
});

test('teclado: el foco queda atrapado dentro del formulario y Escape lo cierra', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
  await expect(dialog.locator('input[name="amount"]')).toBeFocused();
  for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // El foco vuelve al botón que abrió el formulario.
  await expect(page.getByRole('button', { name: 'Agregar gasto' })).toBeFocused();
});
