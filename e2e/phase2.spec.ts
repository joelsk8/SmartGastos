import { expect, test } from '@playwright/test';
import { addExpense, goTo, openApp, testDates } from './helpers';

const money = (text: string | null) => (text ?? '').replace(/\s/g, ' ');

test.describe('registro rápido inteligente', () => {
  test('guarda directo cuando el texto está completo y permite deshacer', async ({ page }) => {
    await openApp(page);
    const quick = page.locator('.quick-bar-wrap');
    await page.getByLabel('Registro rápido').fill('18000 almuerzo nequi');
    await expect(page.getByTestId('quick-hint')).toContainText('Se guardará');
    await expect(page.getByTestId('quick-hint')).toContainText('Nequi');
    await quick.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Gasto guardado')).toBeVisible();
    await expect(page.getByTestId('period-count')).toHaveText('1');
    await expect(page.getByRole('button', { name: 'Editar Almuerzo' })).toBeVisible();

    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Registro deshecho')).toBeVisible();
    await expect(page.getByText('¡Bienvenido a SmartGastos!')).toBeVisible();
  });

  test('si hay ambigüedad pregunta en vez de adivinar', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Registro rápido').fill('50000 mercado tarjeta');
    await expect(page.getByTestId('quick-hint')).toContainText('por confirmar');
    await page.getByRole('button', { name: 'Registrar', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await expect(dialog.locator('input[name="amount"]')).toHaveValue('50.000');
    const question = dialog.getByRole('group', { name: '¿Qué cuenta?' });
    await expect(question).toBeVisible();
    await question.getByRole('button', { name: 'Tarjeta crédito' }).click();
    await expect(question).toBeHidden();
    await expect(dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: 'Tarjeta crédito' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Editar Mercado' })).toBeVisible();
  });

  test('vista previa de lo interpretado y corrección de tipeo', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await dialog.getByLabel('Entrada rápida').fill('25000 gasolna bancolombia');
    const matches = dialog.getByRole('list', { name: 'Interpretación' });
    await expect(matches).toContainText('Transporte › Gasolina');
    await expect(matches.locator('.uncertain')).toContainText('Gasolina');
    await dialog.getByRole('button', { name: 'Aplicar' }).click();
    await expect(dialog.locator('input[name="amount"]')).toHaveValue('25.000');
    await expect(dialog.getByRole('radiogroup', { name: 'Categoría', exact: true }).getByRole('radio', { name: 'Transporte' })).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.getByRole('radio', { name: 'Bancolombia' })).toHaveAttribute('aria-checked', 'true');
  });
});

test.describe('formulario', () => {
  test('la cuenta selecciona su método por defecto', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: 'Daviplata' }).click();
    await expect(dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: 'Pago móvil' })).toHaveAttribute('aria-checked', 'true');
    await dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: 'Tarjeta crédito' }).click();
    await expect(dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: 'Tarjeta crédito' })).toHaveAttribute('aria-checked', 'true');
  });

  test('guardar y otro, duplicar y deshacer eliminación', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await dialog.locator('input[name="amount"]').fill('3500');
    await dialog.locator('input[name="description"]').fill('Tinto');
    await dialog.getByRole('radio', { name: 'Alimentación' }).click();
    await page.getByRole('button', { name: 'Guardar y otro' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[name="amount"]')).toHaveValue('');
    await expect(dialog.locator('input[name="amount"]')).toBeFocused();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Editar Tinto' }).click();
    await page.getByRole('button', { name: 'Duplicar' }).click();
    const copy = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await expect(copy.locator('input[name="description"]')).toHaveValue('Tinto');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(copy).toBeHidden();
    await expect(page.getByTestId('period-count')).toHaveText('2');

    await page.getByRole('button', { name: 'Editar Tinto' }).first().click();
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await page.getByRole('dialog', { name: 'Eliminar gasto' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByTestId('period-count')).toHaveText('1');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Gasto restaurado')).toBeVisible();
    await expect(page.getByTestId('period-count')).toHaveText('2');
  });
});

test.describe('presupuestos', () => {
  test('crear, alertar, desactivar, persistir y eliminar', async ({ page }) => {
    await openApp(page, './#/mas/presupuestos');
    await expect(page.getByText('Aún no tienes presupuestos')).toBeVisible();
    await page.getByRole('button', { name: 'Nuevo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Nuevo presupuesto' });
    await sheet.locator('input[name="amount"]').fill('100000');
    await sheet.getByLabel('Aplica a').selectOption({ label: '🍽️ Alimentación' });
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Presupuesto creado')).toBeVisible();
    await expect(page.locator('.budget-card')).toContainText('0%');

    // Duplicado
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await page.getByRole('dialog', { name: 'Nuevo presupuesto' }).locator('input[name="amount"]').fill('5000');
    await page.getByRole('dialog', { name: 'Nuevo presupuesto' }).getByLabel('Aplica a').selectOption({ label: '🍽️ Alimentación' });
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Ya existe un presupuesto para esa categoría y período')).toBeVisible();
    await page.keyboard.press('Escape');

    // Un gasto que lleva el presupuesto al 85 % genera alerta.
    await addExpense(page, { amount: '85000', description: 'Mercado grande', category: 'Alimentación' });
    await expect(page.getByText('Presupuesto mensual de Alimentación al 85%')).toBeVisible();
    await expect(page.locator('.budget-card').first()).toContainText('85%');
    await expect(page.locator('.budget-card').first()).toContainText('Cerca del límite');

    // Inicio muestra el resumen de presupuestos.
    await goTo(page, 'Inicio');
    await expect(page.getByRole('heading', { name: 'Presupuestos' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: /Alimentación: 85% usado/ })).toBeVisible();

    // Superar el límite.
    await addExpense(page, { amount: '20000', description: 'Domicilio', category: 'Alimentación' });
    await expect(page.getByText(/Presupuesto mensual de Alimentación superado/)).toBeVisible();

    // Desactivar y comprobar persistencia.
    await page.goto('./#/mas/presupuestos');
    await page.getByRole('button', { name: 'Editar presupuesto Alimentación' }).click();
    await page.getByRole('dialog', { name: 'Editar presupuesto' }).getByText('Activo', { exact: true }).click();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Desactivados' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Desactivados' })).toBeVisible();

    // Eliminar con confirmación.
    await page.getByRole('button', { name: 'Editar presupuesto Alimentación' }).click();
    await page.getByRole('button', { name: 'Eliminar presupuesto' }).click();
    await page.getByRole('dialog', { name: 'Eliminar presupuesto' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Aún no tienes presupuestos')).toBeVisible();
  });
});

test.describe('dashboard y análisis', () => {
  test('compara con el período anterior y proyecta', async ({ page }) => {
    const { sameDayLastMonth } = testDates();
    await openApp(page);
    await addExpense(page, { amount: '10000', description: 'Mes pasado', category: 'Otros', date: sameDayLastMonth });
    await addExpense(page, { amount: '20000', description: 'Este mes', category: 'Otros' });
    await expect(page.getByTestId('period-comparison')).toContainText('▲ 100%');
    await expect(page.getByTestId('period-comparison')).toContainText(/\$\s10\.000/);
    await expect(page.getByText(/Proyección al cierre|Período cerrado/)).toBeVisible();

    await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
    expect(money(await page.getByTestId('period-total').textContent())).toBe('$ 10.000');
  });

  test('ranking con subcategorías y enlace al historial filtrado', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Registro rápido').fill('18000 almuerzo nequi');
    await page.locator('.quick-bar-wrap').getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByTestId('period-count')).toHaveText('1');
    await page.getByLabel('Registro rápido').fill('20000 almuerzo efectivo');
    await page.locator('.quick-bar-wrap').getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByTestId('period-count')).toHaveText('2');
    await addExpense(page, { amount: '50000', description: 'Gasolina', category: 'Transporte' });

    await goTo(page, 'Análisis');
    const ranking = page.locator('.ranking');
    await expect(ranking.locator('.rank-name').first()).toHaveText('Transporte');
    await ranking.getByRole('button', { name: /Alimentación/ }).click();
    await expect(ranking).toContainText('Almuerzo');
    await expect(page.getByRole('heading', { name: 'Gastos más frecuentes' })).toBeVisible();
    await expect(page.locator('.frequent')).toContainText('2 veces');
    await expect(page.getByRole('heading', { name: 'Por día de la semana' })).toBeVisible();

    await page.getByRole('link', { name: 'Ver gastos de Alimentación' }).click();
    await expect(page).toHaveURL(/#\/gastos\?categoria=cat-alimentacion/);
    await expect(page.getByTestId('results-summary')).toContainText('2 gastos');
  });
});

test.describe('cuentas y respaldo', () => {
  test('editar el método por defecto de una cuenta', async ({ page }) => {
    await openApp(page, './#/mas/cuentas');
    await page.locator('.entry-row', { hasText: 'Bancolombia' }).click();
    const sheet = page.getByRole('dialog', { name: 'Editar cuenta' });
    await sheet.getByLabel('Método de pago por defecto').selectOption({ label: '🔄 Transferencia' });
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Cambios guardados')).toBeVisible();

    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo gasto' });
    await dialog.getByRole('radiogroup', { name: 'Cuenta' }).getByRole('radio', { name: 'Bancolombia' }).click();
    await expect(dialog.getByRole('radiogroup', { name: 'Método de pago' }).getByRole('radio', { name: 'Transferencia' })).toHaveAttribute('aria-checked', 'true');
  });

  test('el respaldo incluye los presupuestos', async ({ page }) => {
    await openApp(page, './#/mas/presupuestos');
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await page.getByRole('dialog', { name: 'Nuevo presupuesto' }).locator('input[name="amount"]').fill('2000000');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.locator('.budget-card')).toContainText('Total general');

    await page.goto('./#/mas/respaldo');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar JSON' }).click();
    const download = await downloadPromise;
    const path = await download.path();

    await page.goto('./#/mas/presupuestos');
    await page.getByRole('button', { name: 'Editar presupuesto Total general' }).click();
    await page.getByRole('button', { name: 'Eliminar presupuesto' }).click();
    await page.getByRole('dialog', { name: 'Eliminar presupuesto' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Aún no tienes presupuestos')).toBeVisible();

    await page.goto('./#/mas/respaldo');
    await page.getByTestId('import-input').setInputFiles(path);
    await page.getByRole('dialog', { name: 'Importar respaldo' }).getByRole('button', { name: 'Importar' }).click();
    await expect(page.getByText(/Importados/)).toBeVisible();
    await page.goto('./#/mas/presupuestos');
    await expect(page.locator('.budget-card')).toContainText('Total general');
  });
});
