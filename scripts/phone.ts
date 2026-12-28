// Screenshots on a few phones and a tablet, both ways up.
// node scripts/phone.ts <folder> [base-url]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, url = 'http://localhost:5173'] = process.argv.slice(2);
mkdirSync(out!, { recursive: true });
const browser = await chromium.launch();
const DEVICES = { small: [667, 320], phone: [844, 390], long: [915, 412], tablet: [1024, 768], upright: [390, 844] } as const;
const queue = Object.entries(DEVICES);
const run = async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, [width, height]] = next;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log(name, e.message));
    await page.addInitScript(() => {
      Object.defineProperty(document, 'fullscreenEnabled', { value: true });
      localStorage.setItem('visiting-hours', JSON.stringify({ version: 3, room: 2, attempt: 1, finished: true }));
    });
    await page.goto(url);
    await page.locator('#menu button').first().waitFor();
    await page.evaluate(`{ const s = window.__game.scene; s.game.loop.stop(); let clock = performance.now();
      window.go = (secs) => { for (let i = 1; i < secs * 60; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } clock += 1000 / 60; s.game.step(clock, 1000 / 60); };
      window.show = (secs) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = secs * 1000; } }; }`);
    const shot = async (what: string, code: string) => { await page.evaluate(code); await page.screenshot({ path: `${out}/${name}-${what}.png` }); };
    if (name === 'upright') await shot('0-turn', 'go(0.5); show(1.2)');
    await shot('1-title', 'go(1.5); show(4)');
    await page.evaluate('[...document.querySelectorAll("#menu button")].find((b) => b.textContent.includes("Settings")).click()');
    await shot('2-settings', 'show(4)');
    await page.evaluate('window.__game.play(); go(2.5)');
    await shot('3-play', 'show(4)');
    await page.evaluate('window.__game.togglePause()');
    await shot('4-pause', 'show(4)');
    await page.evaluate('window.__game.menu.care(() => {})');
    await shot('5-care', 'show(4)');
    await page.close();
  }
};
await Promise.all([run(), run(), run()]);
await browser.close();
