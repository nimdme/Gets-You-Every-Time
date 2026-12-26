// Screenshots each chapter's title, the menus and the way in, frame by frame.
// node scripts/title.ts <folder> [base-url]
import { chromium } from '@playwright/test';
import { ROOMS } from '../src/content/rooms/index.ts';
const nr = (id: string) => ROOMS.findIndex((r) => r.id === id);
import { mkdirSync } from 'node:fs';
const [out, url = 'http://localhost:5173'] = process.argv.slice(2);
mkdirSync(out!, { recursive: true });
const browser = await chromium.launch();
const open = async (save: object, size = { width: 960, height: 540 }) => {
  const page = await browser.newPage({ viewport: size });
  page.on('pageerror', (e) => console.log(e.message));
  await page.addInitScript((s) => localStorage.setItem('visiting-hours', JSON.stringify({ version: 3, ...s })), save);
  await page.goto(url);
  await page.locator('#menu button').first().waitFor();
  // frames are set by hand so a slow machine gets the same shots
  await page.evaluate(`{ const s = window.__game.scene; s.game.loop.stop(); let clock = performance.now();
    window.go = (secs) => { for (let i = 1; i < secs * 60; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } clock += 1000 / 60; s.game.step(clock, 1000 / 60); };
    window.show = (secs) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = secs * 1000; } }; }`);
  return page;
};
type Page = Awaited<ReturnType<typeof open>>;
const shot = async (page: Page, name: string, code: string) => { await page.evaluate(code); await page.screenshot({ path: `${out}/${name}.png` }); };
await Promise.all([
  ...['first-step', 'lake', 'the-watch', 'under-snow', 'good-words'].map(nr).map(async (room, i) => { const p = await open({ room }); await shot(p, `title-${i + 1}`, 'go(1.5); show(4)'); await p.close(); }),
  (async () => { const p = await open({ finished: true }); await shot(p, 'title-6', 'go(1.5); show(4)'); await p.close(); })(),
  (async () => { const p = await open({}); for (const t of [0.6, 1.1, 1.5, 1.7, 1.9, 2.2]) await shot(p, `title-in-${t}`, `go(0.4); show(${t})`); await p.close(); })(),
  (async () => {
    const p = await open({ room: nr('lake') });
    await shot(p, 'way-0.00', 'go(1.5); show(4)');
    await p.evaluate('document.querySelector("#menu button.main").click()');
    let at = 0;
    for (const t of [0.3, 0.55, 0.8, 1, 1.3, 1.5, 1.75, 2]) { await shot(p, `way-${t.toFixed(2)}`, `go(${t - at}); show(${t})`); at = t; }
    await p.close();
  })(),
  ...([['wide', 960, 540], ['phone', 844, 390], ['portrait', 390, 844]] as const).map(async ([name, width, height]) => {
    const p = await open({ room: nr('lake'), finished: true }, { width, height });
    await shot(p, `sign-${name}-0`, 'go(1.5); show(4)');
    await p.evaluate('[...document.querySelectorAll("#menu button")].at(-1).click()');
    await shot(p, `sign-${name}-1`, 'show(4)');
    await p.evaluate('window.__game.play(); go(1.5); window.__game.togglePause();');
    if (name === 'wide') for (const t of [0.08, 0.16, 0.24, 0.4, 0.7]) await shot(p, `drop-${t.toFixed(2)}`, `show(${t})`);
    await shot(p, `sign-${name}-3`, 'show(4)');
    if (name === 'wide') { await p.evaluate('window.__game.menu.hide()'); await shot(p, `sign-${name}-4`, 'go(0.1); show(4)'); }
    await p.close();
  }),
]);
await browser.close();
