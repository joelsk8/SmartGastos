import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';

export const APP_ID = 'io.github.joelsk8.smartgastos';
const EXPORTS = '/sdcard/Documents/SmartGastos';
const adbPath = process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, 'platform-tools', 'adb') : 'adb';
const run = (...args: string[]) => execFileSync(adbPath, args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 });

let serial = '';
/** Solo emuladores (con ANDROID_SERIAL se elige cuál): las pruebas borran los datos de la app y en un teléfono serían los del usuario. */
function emulator(): string {
  const online = [...run('devices').toString().matchAll(/^(emulator-\d+)\s+device$/gm)].map((m) => m[1]!);
  serial ||= online.find((s) => !process.env.ANDROID_SERIAL || s === process.env.ANDROID_SERIAL) ?? '';
  if (!serial) throw new Error('No hay un emulador de Android encendido');
  return serial;
}

export const adb = (...args: string[]) => run('-s', emulator(), ...args);
export const shell = (command: string) => adb('shell', command).toString().trim();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until<T>(what: string, read: () => T | Promise<T>, timeout = 20_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(150)) {
    const value = await Promise.resolve().then(read).catch(() => null);
    if (value) return value;
  }
  throw new Error(`Tiempo agotado: ${what}`);
}

export const resumed = () => shell('dumpsys activity activities').match(/ResumedActivity.*/)?.[0]?.includes(APP_ID) ?? false;

/** Abre la app como lo haría el usuario y se conecta a su vista web. */
export async function launch(): Promise<{ browser: Browser; page: Page }> {
  shell(`am start -n ${APP_ID}/.MainActivity`);
  const pid = await until('proceso de la app', () => shell(`pidof ${APP_ID} || true`));
  await until('depuración de la vista web', () => shell('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`));
  const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`).toString().trim();
  return until('página de la app', async () => {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    const page = browser.contexts()[0]?.pages()[0];
    return page ? { browser, page } : null;
  });
}

export const kill = () => shell(`am force-stop ${APP_ID}`);

/** App recién instalada: sin datos ni archivos exportados. */
export function reset() {
  shell('cmd alarm set-timezone America/Bogota');
  shell(`pm clear ${APP_ID}`);
  shell(`rm -rf ${EXPORTS}`);
}

export const exportedFiles = () => shell(`ls ${EXPORTS} 2>/dev/null || true`).split(/\s+/).filter(Boolean);
export const readExported = (name: string) => adb('exec-out', `cat ${EXPORTS}/${name}`);
