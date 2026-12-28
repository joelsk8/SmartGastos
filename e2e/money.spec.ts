import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addExpense, addIncome, addReceivable, expectMoney, goTo, money, openApp, pickAccount, setBalance } from './helpers';

async function payCard(page: Page, card: string, from: string, amount: string | 'todo') {
  await page.goto('./#/mas/tarjetas');
  await page.getByRole('button', { name: `Registrar pago de ${card}` }).click();
  const dialog = page.getByRole('dialog', { name: `Pagar ${card}` });
  if (amount === 'todo') await dialog.getByRole('button', { name: /Pagar todo/ }).click();
  else await dialog.locator('input[name="amount"]').fill(amount);
  await pickAccount(dialog.getByLabel('Pagar desde'), from);
  await dialog.getByRole('button', { name: 'Registrar pago' }).click();
  return dialog;
}

test('ingreso y gasto normal actualizan disponible, ingresos y diferencia', async ({ page }) => {
  await openApp(page);
  await setBalance(page, 'Nequi', '100000');
  await addIncome(page, { amount: '500000', description: 'Sueldo', account: 'Nequi' });
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 600.000');
  await addExpense(page, { amount: '50000', description: 'Mercado', category: 'Alimentación', account: 'Nequi' });
  await expectMoney(page, 'available', '$ 550.000');
  await expectMoney(page, 'period-income', '$ 500.000');
  await expectMoney(page, 'period-net', '$ 450.000');
  await expectMoney(page, 'period-total', '$ 50.000');
  await expect(page.getByTestId('smart-summary')).toContainText('Tus ingresos superan tus gastos');

  // Evolución: alterna entre gasto y dinero disponible.
  await page.getByRole('group', { name: 'Qué mostrar' }).getByRole('button', { name: 'Disponible' }).click();
  await expect(page.getByText('Evolución del dinero disponible')).toBeAttached();

  // Editar y eliminar el ingreso ajusta el saldo; persiste al recargar.
  await page.goto('./#/mas/ingresos');
  await page.getByRole('button', { name: 'Editar Sueldo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar ingreso' });
  await dialog.locator('input[name="amount"]').fill('300000');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
  await page.goto('./#/');
  await page.reload();
  await expectMoney(page, 'available', '$ 350.000');
  await page.goto('./#/mas/ingresos');
  await page.getByRole('button', { name: 'Editar Sueldo' }).click();
  await page.getByRole('button', { name: 'Eliminar ingreso' }).click();
  await page.getByRole('dialog', { name: 'Eliminar ingreso' }).getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.getByText('Aún no tienes ingresos')).toBeVisible();
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 50.000');
});

test('sin saldos indicados no se inventa un disponible negativo', async ({ page }) => {
  await openApp(page);
  await addExpense(page, { amount: '18000', description: 'Almuerzo', category: 'Alimentación', account: 'Nequi' });
  await expect(page.getByTestId('available')).toHaveText('Sin saldo');
  await expect(page.getByRole('link', { name: 'Indicar saldos' })).toBeVisible();
});

test('tarjeta: la compra sube la deuda; pago parcial y total no son otro gasto', async ({ page }) => {
  await openApp(page);
  await setBalance(page, 'Bancolombia', '500000');
  await goTo(page, 'Inicio');
  await page.getByRole('button', { name: 'Agregar gasto' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Nu', exact: true }).click();
  await expect(page.getByTestId('credit-hint')).toBeVisible();
  await page.keyboard.press('Escape');

  await addExpense(page, { amount: '200000', description: 'Zapatos', category: 'Ropa', account: 'Nu' });
  await expectMoney(page, 'available', '$ 500.000');
  await expectMoney(page, 'debt', '$ 200.000');
  await expect(page.getByTestId('smart-summary')).toContainText('Tu deuda de tarjetas aumentó');

  // Pagar más que la deuda no se permite.
  const dialog = await payCard(page, 'Nu', 'Bancolombia', '250000');
  await expect(dialog.getByText(/La deuda es de/)).toBeVisible();
  await dialog.locator('input[name="amount"]').fill('50000');
  await dialog.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(dialog).toBeHidden();
  await expectMoney(page, 'total-debt', '$ 150.000');
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 450.000');
  await expectMoney(page, 'period-total', '$ 200.000');

  await payCard(page, 'Nu', 'Bancolombia', 'todo');
  await expect(page.getByText('Nu quedó sin deuda')).toBeVisible();
  await expectMoney(page, 'total-debt', '$ 0');

  // Historial: compra y dos pagos; eliminar un pago devuelve la deuda.
  await page.getByRole('button', { name: /^Ver Nu/ }).click();
  const detail = page.getByRole('dialog', { name: 'Nu', exact: true });
  await expect(detail.getByRole('list', { name: 'Pagos' }).getByRole('listitem')).toHaveCount(2);
  await expect(detail.getByRole('list', { name: 'Compras' })).toContainText('Zapatos');
  await detail.getByRole('button', { name: /Eliminar Pago desde Bancolombia de \$\s50\.000/ }).click();
  await page.getByRole('dialog', { name: 'Eliminar pago' }).getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(detail.getByRole('list', { name: 'Pagos' }).getByRole('listitem')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expectMoney(page, 'total-debt', '$ 50.000');
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 350.000');
  await expect(page.getByTestId('period-count')).toHaveText('1');
});

test('tarjeta nueva con deuda y vencimiento; archivarla la deja inactiva', async ({ page }) => {
  await openApp(page);
  await page.goto('./#/mas/tarjetas');
  await page.getByRole('link', { name: 'Nueva' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva cuenta' });
  await dialog.getByLabel('Nombre').fill('Visa');
  await dialog.getByLabel('Deuda actual').fill('300000');
  await dialog.getByLabel('Día de pago (opcional)').selectOption(String(new Date().getDate()));
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  // Al guardar vuelve a Tarjetas.
  await expect(page.getByRole('heading', { name: 'Tarjetas y deudas' })).toBeVisible();
  await expectMoney(page, 'total-debt', '$ 300.000');
  await goTo(page, 'Inicio');
  await expect(page.getByTestId('smart-summary')).toContainText('El pago de Visa vence hoy');

  await page.goto('./#/mas/tarjetas');
  await page.getByRole('button', { name: /^Ver Visa/ }).click();
  await page.getByRole('dialog', { name: 'Visa' }).getByRole('link', { name: 'Editar' }).click();
  await page.getByRole('dialog', { name: 'Editar cuenta' }).getByRole('button', { name: 'Archivar' }).click();
  await expect(page.locator('.card', { has: page.getByRole('heading', { name: 'Inactivas' }) })).toContainText('Visa');
  await expectMoney(page, 'total-debt', '$ 300.000');
});

test('por cobrar: préstamo, cobro parcial y total', async ({ page }) => {
  await openApp(page);
  await setBalance(page, 'Nequi', '100000');
  await addReceivable(page, { amount: '80000', person: 'Juan', concept: 'Préstamo', account: 'Nequi', source: 'Nequi' });
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 20.000');
  await expectMoney(page, 'receivable', '$ 80.000');

  const collect = async (amount?: string) => {
    await page.goto('./#/mas/por-cobrar');
    await page.getByRole('button', { name: 'Registrar cobro de Juan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cobro de Juan' });
    await expect(dialog.getByLabel('Cuenta donde lo recibiste')).toHaveValue('acc-nequi');
    if (amount) await dialog.locator('input[name="amount"]').fill(amount);
    await dialog.getByRole('button', { name: 'Registrar cobro' }).click();
    await expect(dialog).toBeHidden();
  };
  await collect('30000');
  await expectMoney(page, 'total-receivable', '$ 50.000');
  await collect();
  await expectMoney(page, 'total-receivable', '$ 0');
  await expect(page.locator('.card', { has: page.getByRole('heading', { name: 'Cobrados' }) })).toContainText('Juan');
  await page.getByRole('button', { name: /^Ver Juan/ }).click();
  await expect(page.getByRole('dialog').getByRole('list', { name: 'Cobros' }).getByRole('listitem')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 100.000');
  await expectMoney(page, 'receivable', '$ 0');
  await goTo(page, 'Gastos');
  await expect(page.getByTestId('results-summary')).toContainText('0 gastos');
});

test('respaldo y CSV incluyen ingresos, pagos y por cobrar', async ({ page }) => {
  await openApp(page);
  await setBalance(page, 'Bancolombia', '500000');
  await addIncome(page, { amount: '100000', description: 'Venta', account: 'Bancolombia' });
  await goTo(page, 'Inicio');
  await addExpense(page, { amount: '200000', description: 'Zapatos', category: 'Ropa', account: 'Nu' });
  await payCard(page, 'Nu', 'Bancolombia', '50000');
  await expectMoney(page, 'total-debt', '$ 150.000');
  await addReceivable(page, { amount: '80000', person: 'Juan', concept: 'Préstamo' });

  await page.goto('./#/mas/respaldo');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar JSON' }).click()]);
  const path = await backup.path();

  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const sheet = page.getByRole('dialog', { name: 'Exportar CSV' });
  await sheet.getByRole('radio', { name: 'Movimientos' }).click();
  await expect(sheet.getByTestId('csv-scope')).toContainText('4 filas');
  const [csv] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Descargar CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/^smartgastos-movimientos-/);
  expect(await readFile(await csv.path(), 'utf8')).toContain('Pago de tarjeta;Pago Nu;Bancolombia;Nu;50000;-50000;-50000');

  // Se altera el estado y se restaura el respaldo.
  await payCard(page, 'Nu', 'Bancolombia', 'todo');
  await expectMoney(page, 'total-debt', '$ 0');
  await page.goto('./#/mas/respaldo');
  await page.getByTestId('import-input').setInputFiles(path);
  await page.getByRole('dialog', { name: 'Importar respaldo' }).getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Importados 1 gastos')).toBeVisible();
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 550.000');
  await expectMoney(page, 'debt', '$ 150.000');
  await expectMoney(page, 'receivable', '$ 80.000');
});

test('una base v4 existente se migra sola al abrir la versión nueva', async ({ page }) => {
  // Crea una base v4 real en el navegador antes de que cargue la aplicación.
  await page.route('**/seed.html', (route) => route.fulfill({ contentType: 'text/html', body: '<p>seed</p>' }));
  await page.goto('./seed.html');
  await page.evaluate(async () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const audit = { createdAt: now.toISOString(), updatedAt: now.toISOString() };
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('smartgastos', 4);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        const db = request.result;
        const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
        for (const [index, key] of [['by-date', 'date'], ['by-category', 'categoryId'], ['by-subcategory', 'subcategoryId'], ['by-account', 'accountId'], ['by-payment-method', 'paymentMethodId'], ['by-recurring', 'recurringId']] as const) expenses.createIndex(index, key);
        const categories = db.createObjectStore('categories', { keyPath: 'id' });
        const accounts = db.createObjectStore('accounts', { keyPath: 'id' });
        const methods = db.createObjectStore('paymentMethods', { keyPath: 'id' });
        db.createObjectStore('meta');
        db.createObjectStore('budgets', { keyPath: 'id' }).createIndex('by-category', 'categoryId');
        const vocabulary = db.createObjectStore('vocabulary', { keyPath: 'id' });
        vocabulary.createIndex('by-term', 'normalized', { unique: true });
        vocabulary.createIndex('by-category', 'categoryId');
        db.createObjectStore('recurring', { keyPath: 'id' });
        categories.put({ id: 'cat-ropa', name: 'Ropa', icon: 'shirt', color: '#a855f7', archived: false, order: 0, subcategories: [], ...audit });
        methods.put({ id: 'pm-tarjeta-credito', name: 'Tarjeta crédito', icon: 'credit-card', archived: false, order: 0, ...audit });
        const account = { icon: 'landmark', archived: false, ...audit };
        accounts.put({ ...account, id: 'acc-nequi', name: 'Nequi', order: 0, defaultPaymentMethodId: null });
        accounts.put({ ...account, id: 'acc-nu', name: 'Nu', order: 1, defaultPaymentMethodId: 'pm-tarjeta-credito' });
        const expense = { time: '10:00', date, categoryId: 'cat-ropa', subcategoryId: null, paymentMethodId: 'pm-tarjeta-credito', note: '', ...audit };
        expenses.put({ ...expense, id: 'e1', amount: 200000, description: 'Zapatos', accountId: 'acc-nu' });
        expenses.put({ ...expense, id: 'e2', amount: 30000, description: 'Medias', accountId: 'acc-nequi' });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
  });
  await openApp(page);
  await expectMoney(page, 'period-total', '$ 230.000');
  await expectMoney(page, 'debt', '$ 200.000');
  await expect(page.getByTestId('available')).toHaveText('Sin saldo');
  expect(money(await page.getByRole('button', { name: 'Editar Zapatos' }).textContent())).toContain('$ 200.000');
});

test('ingresos y pagos funcionan sin conexión', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await addIncome(page, { amount: '500000', description: 'Sueldo', account: 'Nequi' });
  await goTo(page, 'Inicio');
  await addExpense(page, { amount: '100000', description: 'Camisa', category: 'Ropa', account: 'Nu' });
  await payCard(page, 'Nu', 'Nequi', 'todo');
  await expectMoney(page, 'total-debt', '$ 0');
  await goTo(page, 'Inicio');
  await expectMoney(page, 'available', '$ 400.000');
});
