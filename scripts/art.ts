// Dumps every texture as a PNG so someone can redraw it.
// node scripts/art.ts [base-url]
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5173', OUT = 'art/drawn', BIG = 4;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log(e.message));
// export at 4x, and skip art/custom so we always get the original drawing
await page.route('**/src/art/textures.ts*', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/weak\(\) \? 1 : 2/, `weak() ? 1 : ${BIG}`) }); });
await page.route('**/src/art/custom.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const CUSTOM = new Map(); export async function loadCustom() {}' }));
await page.goto(url);
await page.locator('#menu button').first().waitFor();
const names = await page.evaluate(async () => {
  const s = (window as any).__game.scene, { makeTextures } = await import('/src/art/textures.ts' as string);
  s.game.loop.stop();
  for (const chapter of [1, 2, 3, 4, 5]) makeTextures(s, chapter);
  // these two get repainted while the game runs, no point saving them
  return (s.textures.getTextureKeys() as string[]).filter((k) => !['fog', 'drawing.live'].includes(k) && s.textures.get(k).getSourceImage() instanceof HTMLCanvasElement);
});
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.png')) rmSync(`${OUT}/${f}`);
const rows: string[] = [];
for (const name of names.sort()) {
  const [w, h, data] = await page.evaluate((name) => { const c = (window as any).__game.scene.textures.get(name).getSourceImage() as HTMLCanvasElement; return [c.width, c.height, c.toDataURL().split(',')[1]!] as const; }, name);
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64'));
  rows.push(`| \`${name}\` | ${w} x ${h} |`);
}
await browser.close();
writeFileSync(`${OUT}/LIST.md`, `# Every picture\n\nMade by \`node scripts/art.ts\`. Do not edit by hand.\n\n| Name | Size of the file |\n|---|---|\n${rows.join('\n')}\n`);
console.log(`${names.length} pictures`);
