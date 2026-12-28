import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { test as base, type Page } from '@playwright/test';
import { exportedFiles, kill, launch, readExported, reset, resumed, shell, until } from './device';

/**
 * Da a las pruebas la vista web de la app instalada, con los datos recién borrados. Adapta lo que en un
 * celular es distinto: la dirección, las descargas (archivo en Documentos y menú de compartir) y el selector de archivos.
 */
export const androidTest = base.extend({
  page: async ({}, use, info) => {
    reset();
    const { browser, page } = await launch();
    page.setDefaultTimeout(15_000);
    adapt(page, info.outputPath.bind(info));
    await use(page);
    await browser.close();
    kill();
  },
});

export function adapt(page: Page, outputPath: (name: string) => string) {
  const goto = page.goto.bind(page);
  page.goto = (url, options) => goto(new URL(url, 'https://localhost/').href, options);

  const waitForEvent = page.waitForEvent.bind(page) as (event: string, options?: object) => Promise<unknown>;
  page.waitForEvent = ((event: string, options?: object) => (event === 'download' ? exported(outputPath) : waitForEvent(event, options))) as Page['waitForEvent'];

  const getByTestId = page.getByTestId.bind(page);
  page.getByTestId = (id) => {
    const locator = getByTestId(id);
    const setInputFiles = locator.setInputFiles.bind(locator);
    // El archivo está en este equipo y no en el celular: se envía su contenido.
    locator.setInputFiles = (path, options) =>
      setInputFiles(typeof path === 'string' ? { name: basename(path), mimeType: 'application/json', buffer: readFileSync(path) } : path, options);
    return locator;
  };
}

async function exported(outputPath: (name: string) => string) {
  const before = new Set(exportedFiles());
  const name = await until('archivo exportado', () => exportedFiles().find((f) => !before.has(f)));
  await until('menú de compartir', () => !resumed());
  // Mientras el menú se está abriendo, el sistema puede ignorar el Atrás.
  await until('volver a la app', async () => {
    if (!resumed()) shell('input keyevent BACK');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return resumed();
  });
  const path = outputPath(name);
  writeFileSync(path, readExported(name));
  // Sin la hora que se agrega en el celular, es el mismo nombre que en la web.
  return { path: async () => path, suggestedFilename: () => name.replace(/-\d{6}(\.\w+)$/, '$1') };
}
