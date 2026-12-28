// Genera los íconos PNG de la PWA y de iOS (ícono y pantalla de inicio) a partir de public/icons/icon.svg usando
// el Chrome instalado (Playwright). Uso: npm run icons
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const ios = fileURLToPath(new URL('../ios/App/App/Assets.xcassets/', import.meta.url));
const svg = readFileSync(`${dir}icon.svg`, 'utf8');
// Versión "maskable": fondo a sangre y dibujo dentro de la zona segura (80 %).
const maskable = svg
  .replace('rx="112"', 'rx="0"')
  .replace(/(<path[\s\S]*<\/svg>)/, '<g transform="translate(51.2 51.2) scale(0.8)">$1')
  .replace('</svg>', '</g></svg>');

const targets = [
  { file: `${dir}icon-192.png`, size: 192, source: svg },
  { file: `${dir}icon-512.png`, size: 512, source: svg },
  { file: `${dir}apple-touch-icon.png`, size: 180, source: maskable },
  { file: `${dir}maskable-512.png`, size: 512, source: maskable },
  // iOS recorta las esquinas y no admite transparencia. El ícono de Android es vectorial (android/app/src/main/res/drawable).
  { file: `${ios}AppIcon.appiconset/AppIcon-512@2x.png`, size: 1024, source: svg.replace('rx="112"', 'rx="0"'), background: '#0f766e' },
  { file: `${ios}Splash.imageset/splash.png`, size: 2732, iconSize: 420, source: svg, background: '#e9f2ec' },
  { file: `${ios}Splash.imageset/splash-dark.png`, size: 2732, iconSize: 420, source: svg, background: '#050908' },
];

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const { file, size, source, iconSize = size, background } of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const html = `<style>html,body{margin:0;background:${background ?? 'transparent'}}body{display:grid;place-items:center;height:${size}px}svg{display:block;width:${iconSize}px;height:${iconSize}px}</style>${source}`;
    await page.setContent(html);
    await page.screenshot({ path: file, omitBackground: !background });
    await page.close();
    console.log(`✔ ${file}`);
  }
} finally {
  await browser.close();
}
