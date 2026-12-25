// Saves a screenshot of the title and every room: node scripts/shots.ts <output-folder> [base-url]
import { chromium } from '@playwright/test';
const [out, url = 'http://localhost:5173'] = process.argv.slice(2);
const browser = await chromium.launch();
await Promise.all(([['desktop', 1280, 720, false], ['phone', 844, 390, true], ['portrait', 390, 844, true]] as const).map(async ([name, width, height, touch]) => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('pageerror', (e) => console.log(name, e.message));
  await page.goto(url);
  await page.locator('#menu button').first().waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}-title.png` });
  for (let i = 0; i < 5; i++) {
    await page.evaluate((room) => { const g = (window as any).__game; g.save.room = room; g.save.attempt = 0; g.play(); }, i);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${name}-room${i + 1}.png` });
  }
  if (name === 'desktop') {
    // Step the simulation directly: waiting for real play is slow without a graphics card.
    await page.evaluate(() => {
      const g = (window as any).__game;
      g.save.room = 0; g.save.attempt = 0; g.play();
      const right = { left: false, right: true, jump: false };
      const { sim } = g.scene;
      while (!sim.state.blocks[0].dropping) sim.step(right);
      for (let i = 0; i < 12; i++) sim.step(right);
      g.scene.mode = 'attract'; // Holds this moment on screen.
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}-falling.png` });
    await page.evaluate(() => { (window as any).__game.scene.mode = 'play'; });
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}-pause.png` });
}));
await browser.close();
