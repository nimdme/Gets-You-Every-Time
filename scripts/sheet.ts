// Puts a folder of screenshots into one contact sheet.
// node scripts/sheet.ts <folder> <output.png> [name-prefix]
import { chromium } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
const [dir, out, prefix = ''] = process.argv.slice(2) as [string, string, string?];
const files = readdirSync(dir).filter((f) => f.endsWith('.png') && f.startsWith(prefix));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 100 } });
await page.setContent(`<body style="margin:0;background:#111;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${files.map((f) => `<div>${f}<br><img style="width:100%" src="data:image/png;base64,${readFileSync(`${dir}/${f}`).toString('base64')}"></div>`).join('')}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
