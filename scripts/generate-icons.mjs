// Genera los íconos PNG de la PWA a partir de public/icons/icon.svg usando
// el Chrome instalado (Playwright). Uso: npm run icons
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = readFileSync(`${dir}icon.svg`, 'utf8');
// Versión "maskable": fondo a sangre y dibujo dentro de la zona segura (80 %).
const maskable = svg
  .replace('rx="112"', 'rx="0"')
  .replace(/(<path[\s\S]*<\/svg>)/, '<g transform="translate(51.2 51.2) scale(0.8)">$1')
  .replace('</svg>', '</g></svg>');

const targets = [
  { file: 'icon-192.png', size: 192, source: svg },
  { file: 'icon-512.png', size: 512, source: svg },
  { file: 'apple-touch-icon.png', size: 180, source: maskable },
  { file: 'maskable-512.png', size: 512, source: maskable },
];

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const { file, size, source } of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const html = `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${source}`;
    await page.setContent(html);
    await page.screenshot({ path: `${dir}${file}`, omitBackground: true });
    await page.close();
    console.log(`✔ ${file}`);
  }
} finally {
  await browser.close();
}
