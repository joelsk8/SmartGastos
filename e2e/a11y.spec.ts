import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addExpense, addIncome, addReceivable, addTransfer, openApp, setBalance, testDates } from './helpers';

/** Escanea la página con axe (WCAG 2.1 A/AA) y devuelve un resumen legible de las infracciones. */
async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations.map(
    (v) => `[${label}] ${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} {${n.any[0]?.message ?? ''}}`).join(' | ')}`,
  );
}

const SCREENS = [
  ['inicio', './#/'],
  ['gastos', './#/gastos'],
  ['analisis', './#/analisis'],
  ['mas', './#/mas'],
  ['ingresos', './#/mas/ingresos'],
  ['ingreso nuevo', './#/mas/ingresos?nuevo=1'],
  ['transferencias', './#/mas/transferencias'],
  ['transferencia nueva', './#/mas/transferencias?nuevo=1'],
  ['tarjetas', './#/mas/tarjetas'],
  ['tarjeta nueva', './#/mas/cuentas?nueva=tarjeta'],
  ['por cobrar', './#/mas/por-cobrar'],
  ['por cobrar nuevo', './#/mas/por-cobrar?nuevo=1'],
  ['presupuestos', './#/mas/presupuestos'],
  ['recurrentes', './#/mas/recurrentes'],
  ['vocabulario', './#/mas/vocabulario'],
  ['categorias', './#/mas/categorias'],
  ['cuentas', './#/mas/cuentas'],
  ['respaldo', './#/mas/respaldo'],
] as const;

test('pantallas sin infracciones de accesibilidad (modo claro y oscuro)', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page);
  // Datos para que se muestren gráficos, listas y presupuestos.
  await addExpense(page, { amount: '18000', description: 'Almuerzo', category: 'Alimentación' });
  await addExpense(page, { amount: '45000', description: 'Gasolina', category: 'Transporte' });
  await addExpense(page, { amount: '60000', description: 'Audífonos', category: 'Tecnología', account: 'Nu' });
  await setBalance(page, 'Nequi', '10000');
  await addIncome(page, { amount: '900000', description: 'Sueldo', account: 'Bancolombia' });
  await addTransfer(page, { amount: '5000', from: 'Nequi', to: 'Bancolombia' });
  await addReceivable(page, { amount: '80000', person: 'Juan', concept: 'Préstamo' });
  await page.goto('./#/mas/presupuestos');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await page.getByRole('dialog', { name: 'Nuevo presupuesto' }).locator('input[name="amount"]').fill('50000');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('.budget-card')).toBeVisible();
  // Un recurrente vencido (con acciones) y una palabra propia.
  await page.goto('./#/mas/recurrentes');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  const recurring = page.getByRole('dialog', { name: 'Nuevo recurrente' });
  await recurring.getByLabel('Descripción').fill('Arriendo');
  await recurring.locator('input[name="amount"]').fill('1200000');
  await recurring.getByLabel('Próximo pago').fill(testDates().sameDayLastMonth);
  await recurring.getByLabel('Categoría', { exact: true }).selectOption('cat-hogar');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.goto('./#/mas/vocabulario');
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await page.getByRole('dialog').getByLabel('Palabra o expresión').fill('guandolo');
  await page.getByRole('dialog').getByLabel('Categoría', { exact: true }).selectOption('cat-alimentacion');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Palabras propias' })).toBeVisible();

  const violations: string[] = [];
  for (const scheme of ['light', 'dark'] as const) {
    // Movimiento reducido: sin animaciones a mitad de camino que alteren los colores medidos.
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [name, path] of SCREENS) {
      await page.goto(path);
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await page.waitForTimeout(150);
      violations.push(...(await scan(page, `${scheme}/${name}`)));
    }
    // Formulario de gasto abierto.
    await page.goto('./#/');
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    await expect(page.getByRole('dialog', { name: 'Nuevo gasto' })).toBeVisible();
    await page.getByRole('dialog').getByLabel('Entrada rápida').fill('50000 mercado tarjeta');
    await page.waitForTimeout(400);
    violations.push(...(await scan(page, `${scheme}/formulario`)));
    await page.keyboard.press('Escape');
    // Formularios de recurrente y vocabulario.
    await page.goto('./#/mas/recurrentes');
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await expect(page.getByRole('dialog', { name: 'Nuevo recurrente' })).toBeVisible();
    violations.push(...(await scan(page, `${scheme}/formulario-recurrente`)));
    await page.keyboard.press('Escape');
    await page.goto('./#/mas/vocabulario');
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await expect(page.getByRole('dialog', { name: 'Nueva palabra' })).toBeVisible();
    violations.push(...(await scan(page, `${scheme}/formulario-vocabulario`)));
    await page.keyboard.press('Escape');
  }
  expect(violations, violations.join('\n')).toEqual([]);
});
