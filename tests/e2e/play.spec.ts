import { expect, test, type Page } from '@playwright/test';
import replays from '../replays.json' with { type: 'json' };
import type { Game } from '../../src/game.ts';
import type { Input } from '../../src/core/types.ts';

declare global { interface Window { __game: Game } }
type Saved = { attempt: number; replay: [string, number][] };
const rooms = Object.entries(replays as unknown as Record<string, Saved>);

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

async function open(page: Page, save: object = {}) {
  await page.addInitScript((s) => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = '1';
    if (Object.keys(s).length) localStorage.setItem('visiting-hours', JSON.stringify({ version: 1, ...s }));
  }, save);
  await page.goto('/?lite');
  await expect(page.locator('#menu button').first()).toBeVisible();
}
async function skipIntro(page: Page) {
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7)).toBe(true);
  await page.locator('#stage').dispatchEvent('pointerdown');
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode)).toBe('play');
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('visiting-hours')!));

rooms.forEach(([id, { attempt, replay }], i) => {
  test(`${id} can be finished in the browser`, async ({ page }) => {
    await open(page, { room: i, attempt: Math.max(1, attempt) });
    await page.evaluate(({ replay, i, attempt }) => {
      const g = window.__game;
      g.scene.script = replay.flatMap(([k, n]): Input[] => Array.from({ length: n }, () => ({ left: k.includes('L'), right: k.includes('R'), jump: k.includes('J') })));
      g.save.room = i;
      g.save.attempt = attempt;
      g.scene.haste = !i ? 1 : g.scene.script.length > 3000 ? 6 : 3; // Fixed ticks, so a faster replay gives the same result.
      g.play(false);
    }, { replay, i, attempt });
    if (i < rooms.length - 1) await expect.poll(async () => (await saved(page)).room, { timeout: 40_000 }).toBe(i + 1);
    else {
      await expect.poll(() => page.evaluate(() => !!window.__game.scene.film?.locked), { timeout: 40_000 }).toBe(true);
    }
    expect(await page.evaluate(() => window.__game.save.falls)).toBe(0);
  });
});

test('a new player falls on the first step, returns quickly, and keeps their place', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Come in' }).click();
  await skipIntro(page);
  await expect(page.locator('#caption')).toContainText('Grandpa built all of this');
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { intervals: [10] }).toBe('falling');
  const ms = await page.evaluate(() => new Promise<number>((done) => {
    const t = performance.now();
    const look = () => (window.__game.scene.mode === 'play' ? done(performance.now() - t) : requestAnimationFrame(look));
    look();
  }));
  expect(ms).toBeLessThan(500);
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('#caption')).toContainText('Gets you every time');
  expect(await saved(page)).toMatchObject({ falls: 1, attempt: 1 });
  await expect(page.locator('body')).not.toContainText(/\b1\b|falls/i);

  expect((await saved(page)).lanterns).toHaveLength(1);

  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  expect(await page.evaluate(() => window.__game.save)).toMatchObject({ falls: 1, attempt: 1, room: 0 });
});

test('Chapter 1 leads through the hill into Chapter 2', async ({ page }) => {
  await open(page, { room: 4, attempt: 0, falls: 9 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.evaluate(() => window.__game.advance());
  for (let film = 0; film < 2; film++) {
    await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
    await page.locator('#stage').dispatchEvent('pointerdown');
  }
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 15_000 }).toBe('play');
  expect(await saved(page)).toMatchObject({ room: 5, falls: 9, chapterDone: 1 });
});

test('the ending counts the real falls, cannot be skipped by accident, and starts everything over', async ({ page }) => {
  await open(page, { room: 24, attempt: 0, falls: 37 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.evaluate(() => window.__game.advance());
  const film = (to: number) => page.evaluate((to) => { const s = window.__game.scene; const f = s.film; while (f && s.film === f && f.time < to) f.update(0.05); }, to);
  await film(2);
  await page.keyboard.press('Space', { delay: 120 });
  await expect(page.locator('#caption')).toContainText('WrenHa! Gets you every time');
  // The game is seen again, as it really was.
  await film(38);
  await expect(page.locator('#caption')).toContainText('WrenIf you ever get lost in there');
  await film(65);
  await expect(page.locator('#caption')).toContainText('TomasDid I ever find them?');
  await film(94);
  await expect(page.locator('#words')).toHaveText('You went looking for Wren37times.');
  await film(105.2);
  await expect(page.locator('#words strong')).toHaveText('0');
  await film(110.2);
  await expect(page.locator('#caption')).toContainText("Morning! I'm Wren.");
  await film(134);
  await expect.poll(() => page.evaluate(() => window.__game.scene.sim.def.id)).toBe('again-tomorrow');
  await film(4);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  // The recording plays alone: the waltz has faded out underneath it.
  const sound = () => page.evaluate(() => { const a = window.__game.audio as unknown as { mood: string; record: HTMLAudioElement | null; tune: GainNode }; return { mood: a.mood, moving: (a.record?.currentTime ?? 0) > 0.2 && !a.record!.paused, waltz: a.tune.gain.value < 0.05 }; });
  await expect.poll(sound, { timeout: 10_000 }).toEqual({ mood: 'record', moving: true, waltz: true });
  await film(8.5);
  await expect(page.locator('#words')).toHaveText('He forgot my name.');
  await film(16);
  await expect(page.locator('#words')).toHaveText('He never forgot to look for me.');
  // The licence for the music asks for these words.
  const signs = () => page.evaluate(() => window.__game.scene.children.list.map((o) => (o as { text?: string }).text ?? '').join('|'));
  let credit = '';
  for (let t = 60; t < 100 && !credit.includes('Kevin MacLeod'); t += 3) { await film(t); credit = await signs(); }
  expect(credit).toContain('Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0\nhttp://creativecommons.org/licenses/by/4.0/');
  await film(400);
  await expect(page.getByText('You have been here before')).toBeVisible();
  expect(await saved(page)).toMatchObject({ room: 0, falls: 0, attempt: 0, finished: true });
});

test('standing still when lost brings somebody', async ({ page }) => {
  await open(page, { room: 19, attempt: 0, falls: 5 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(() => page.evaluate(() => !!window.__game.scene.film?.locked), { timeout: 25_000 }).toBe(true);
  await expect(page.locator('#caption')).toContainText('There you are', { timeout: 20_000 });
});

test('the intro plays through by itself and hands over control', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page);
  await page.getByRole('button', { name: 'Come in' }).click();
  await expect(page.locator('#caption')).toContainText('the carnival one again', { timeout: 15_000 });
  await expect(page.locator('#caption')).toContainText('Close your eyes', { timeout: 20_000 });
  await expect(page.locator('#caption')).toContainText('a whole carnival', { timeout: 60_000 });
  await expect(page.locator('#card')).toHaveClass('on', { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 30_000 }).toBe('play');
});

test('pause holds the world still, saves settings, and can skip a room', async ({ page }) => {
  await open(page, { room: 1, attempt: 0 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.keyboard.press('Escape');
  const tick = () => page.evaluate(() => window.__game.scene.sim.state.tick);
  const before = await tick();
  await page.waitForTimeout(300);
  expect(await tick()).toBe(before);
  await page.getByLabel('Slower game').check();
  expect((await saved(page)).settings.slow).toBe(true);
  await page.getByRole('button', { name: 'Skip this room' }).click();
  expect((await saved(page)).room).toBe(2);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('touch buttons move and jump', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Come in' }).tap();
    await skipIntro(page);
    const x = () => page.evaluate(() => window.__game.scene.sim.state.player.x);
    const from = await x();
    await page.locator('[data-input=right]').dispatchEvent('pointerdown', await point(page, 'right'));
    await expect.poll(x).toBeGreaterThan(from + 20);
    await page.locator('[data-input=jump]').dispatchEvent('pointerdown', { ...(await point(page, 'jump')), pointerId: 6 });
    await expect.poll(() => page.evaluate(() => window.__game.scene.sim.state.player.vy)).toBeLessThan(0);
  });
});
async function point(page: Page, name: string) {
  const b = (await page.locator(`[data-input=${name}]`).boundingBox())!;
  return { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, pointerId: 5, bubbles: true };
}
