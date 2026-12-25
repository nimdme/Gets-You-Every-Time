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
/** Presses a button on the title, and waits until the way in has led to the game. */
async function enter(page: Page, name: string) {
  await page.getByRole('button', { name }).click();
  await expect(page.locator('#menu')).toBeHidden();
}
async function skipIntro(page: Page) {
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
  // The first tap may only say what a second one does.
  await expect.poll(async () => { await page.locator('#stage').dispatchEvent('pointerdown'); return page.evaluate(() => window.__game.scene.mode); }).toBe('play');
}
/** Skips the words before a first story. The opening itself must come next, not be lost with them. */
async function skipForeword(page: Page, skip: () => Promise<void>) {
  await expect(page.locator('#words')).toHaveClass(/on/, { timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7)).toBe(true);
  await skip();
  await expect(page.locator('#words')).not.toHaveClass(/on/);
  expect(await page.evaluate(() => window.__game.scene.mode)).toBe('film');
}
/** Which chapters' scenery is in memory, and whether anything shown has lost its picture. */
const scenery = (page: Page) => page.evaluate(() => {
  const s = window.__game.scene, lost: string[] = [];
  const look = (list: any[]) => { for (const o of list) { if (o.texture?.key === '__MISSING' || (o.texture && !o.texture.manager)) lost.push(o.type); if (o.list) look(o.list); } };
  look(s.children.list);
  return { chapters: [...new Set(s.textures.getTextureKeys().map((k) => /^ch(\d)\./.exec(k)?.[1]).filter(Boolean))].sort().join(), lost };
});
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
      // The recorded route does not stop for the scene at the still water, which has tests of its own.
      delete g.scene.sim.def.stillWater;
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
  await enter(page, 'Come in');
  await skipIntro(page);
  await expect(page.locator('#caption')).toContainText('Grandpa built all of this');
  await expect(page.locator('#caption')).toHaveClass(/strip/);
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
  await enter(page, 'Continue');
  expect(await page.evaluate(() => window.__game.save)).toMatchObject({ falls: 1, attempt: 1, room: 0 });
});

test('a new room is never seen before it has been drawn', async ({ page }) => {
  await open(page, { room: 1, attempt: 1, falls: 1 });
  await enter(page, 'Continue');
  // Frame by frame through the curtain, and then through a fall. Everything that covers the picture has to be where the camera is.
  const seen = await page.evaluate(() => {
    const s = window.__game.scene as any, off: string[] = [];
    s.game.loop.stop();
    let clock = performance.now(), loads = 0, sim = s.sim;
    const step = (what: string) => {
      clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60);
      const view = s.cameras.main.midPoint, left = s.left, top = s.top;
      if (s.sim !== sim) { sim = s.sim; loads++; }
      if (Math.abs(s.cover.x - left + 20) > 1 || Math.abs(s.cover.y - top + 20) > 1) off.push(`${what}: shade`);
      if (Math.abs(s.paper.x - left + 20) > 1) off.push(`${what}: paper`);
      if (s.curtain.visible && s.curtainAt === 1 && (Math.abs(s.curtain.x - left) > 1 || Math.abs(s.curtain.y - top) > 1)) off.push(`${what}: curtain`);
      return view;
    };
    // At the far end of the room, as the player is when it is finished.
    for (let i = 0; i < 200 && s.mode !== 'play'; i++) step('coming in');
    s.sim.state.player.x = s.sim.state.balloon.x; s.sim.state.player.y = s.sim.state.balloon.y;
    for (let i = 0; i < 60; i++) step('playing');
    if (s.mode !== 'leaving') s.react({ type: 'done' });
    for (let i = 0; i < 1500 && s.mode !== 'play'; i++) step('curtain');
    s.view.x += 60;
    s.react({ type: 'fall' });
    for (let i = 0; i < 120; i++) step('fall');
    return { loads, off };
  });
  expect(seen).toEqual({ loads: 2, off: [] });
});

test('the still water shows an old man and a child, and then the walk goes on', async ({ page }) => {
  const room = rooms.findIndex(([id]) => id === 'who-is-that');
  await open(page, { room, attempt: 0 });
  await enter(page, 'Continue');
  const seen = await page.evaluate(() => {
    const s = window.__game.scene as any;
    s.game.loop.stop();
    let clock = performance.now();
    const step = () => { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); };
    const look = () => ({ truth: s.truth, old: s.mirrorOld.visible && s.mirrorOld.alpha > 0.9, kid: s.mirrorKid.visible && s.mirrorKid.alpha > 0.9, plain: s.mirrorHero.alpha > 0.5 });
    for (let i = 0; i < 200 && s.mode !== 'play'; i++) step();
    // Somebody standing on the near end of the jetty, who then walks on.
    const p = s.sim.state.player;
    p.x = 24.5 * 30; p.y = 13 * 30 - 28; p.vx = p.vy = 0;
    s.pal.feet.place(p.x - 10, 13 * 30);
    for (let i = 0; i < 30; i++) step();
    const before = look();
    s.script = Array.from({ length: 60 }, () => ({ left: false, right: true, jump: false }));
    for (let i = 0; i < 120 && s.mode === 'play'; i++) step();
    const began = s.mode;
    for (let i = 0; i < 60 * 9; i++) step();
    const after = look(), apart = Math.abs(s.mirrorOld.x - s.mirrorKid.x);
    for (let i = 0; i < 60 * 12 && s.mode === 'film'; i++) step();
    return { before, began, after, apart: Math.round(apart), mode: s.mode, turned: s.cameras.main.rotation };
  });
  expect(seen).toEqual({ before: { truth: 0, old: false, kid: false, plain: true }, began: 'film', after: { truth: 1, old: true, kid: true, plain: false }, apart: 44, mode: 'play', turned: 0 });
});

test('nobody can jump past the still water', async ({ page }) => {
  const room = rooms.findIndex(([id]) => id === 'who-is-that');
  await open(page, { room, attempt: 0 });
  await enter(page, 'Continue');
  page.on('console', (m) => { if (m.text().startsWith('longest')) console.log(m.text()); });
  const missed = await page.evaluate((room) => {
    const g = window.__game, s = g.scene as any, bad: string[] = [];
    s.game.loop.stop();
    let clock = performance.now();
    const step = () => { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); };
    let slowest = 0;
    // Off the last platform in every way: long glides, short hops, and taking off early or late.
    for (const [on, off] of [[400, 8], [60, 8], [30, 8], [20, 20], [12, 8], [8, 30], [45, 25]] as const) for (const from of [19.3, 20.4, 21.2]) for (const wrenAt of [20, 14.5]) {
      const name = `jump ${on}/${off} from ${from}, Wren at ${wrenAt}`;
      s.begin(room, false);
      const p = s.sim.state.player;
      p.x = from * 30; p.y = 12 * 30 - 28;
      s.pal.feet.place(wrenAt * 30, (wrenAt < 18 ? 11 : 12) * 30);
      s.script = Array.from({ length: 1200 }, (_, i) => ({ left: false, right: true, jump: i % (on + off) < on }));
      let waited = 0;
      for (let i = 0; i < 1500 && s.mode === 'play'; i++) { step(); if (s.awaited) waited++; }
      slowest = Math.max(slowest, waited / 60);
      const x = s.sim.state.player.x / 30;
      if (s.mode !== 'film' || x > 38.4 || !s.sim.state.player.grounded) { bad.push(`${name}: ${s.mode} at ${x.toFixed(1)}`); continue; }
      if (waited > 150) bad.push(`${name}: waited ${(waited / 60).toFixed(1)} s`);
      for (let t = 0; t < 150; t++) step();
      if (Math.abs(Math.abs(s.pal.x - s.sim.state.player.x - 9) - 44) > 3) bad.push(`${name}: not beside him`);
      // And then the two of them can go on: along the jetty, onto the boat and across.
      if (on === 400) {
        for (let t = 0; t < 1200 && s.mode === 'film'; t++) step();
        for (let t = 0; t < 3600 && s.mode === 'play'; t++) {
          const q = s.sim.state.player, boat = s.sim.state.blocks.find((b: any) => b.id === 's'), edge = q.x + 18 > 38.7 * 30 && q.x < 39 * 30, onBoat = q.on === 's';
          const go = onBoat ? boat.x > 46.5 * 30 : edge && q.grounded ? boat.x < 41.6 * 30 : true;
          s.script = [{ left: false, right: go, jump: (!q.grounded && q.vy < 200) || (go && (edge || onBoat)) }];
          step();
        }
        if (s.mode !== 'leaving') bad.push(`${name}: stuck afterwards at ${(s.sim.state.player.x / 30).toFixed(1)}`);
      }
    }
    console.log(`longest wait ${slowest.toFixed(1)} s`);
    return bad;
  }, room);
  expect(missed).toEqual([]);
});

test('E skips a story scene, and jump does not', async ({ page }) => {
  await open(page);
  await enter(page, 'Come in');
  await skipForeword(page, () => page.keyboard.press('e'));
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7)).toBe(true);
  await page.keyboard.press('Space', { delay: 120 });
  await expect(page.locator('#hint')).toHaveText('Press E to skip');
  expect(await page.evaluate(() => window.__game.scene.mode)).toBe('film');
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode)).not.toBe('film');
});

test('Chapter 1 leads through the hill into Chapter 2', async ({ page }) => {
  await open(page, { room: 4, attempt: 0, falls: 9 });
  await enter(page, 'Continue');
  await page.evaluate(() => window.__game.advance());
  for (let film = 0; film < 2; film++) {
    await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
    // The first tap says what a second one does.
    for (let tap = 0; tap < 2; tap++) await page.locator('#stage').dispatchEvent('pointerdown');
  }
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 15_000 }).toBe('play');
  expect(await saved(page)).toMatchObject({ room: 5, falls: 9, chapterDone: 1 });
  expect(await scenery(page)).toEqual({ chapters: '2', lost: [] });
});

test('the ending counts the real falls, cannot be skipped by accident, and starts everything over', async ({ page }) => {
  await open(page, { room: 24, attempt: 0, falls: 37 });
  await enter(page, 'Continue');
  await page.evaluate(() => window.__game.advance());
  const film = (to: number) => page.evaluate((to) => { const s = window.__game.scene; const f = s.film; while (f && s.film === f && f.time < to) f.update(0.05); }, to);
  await film(2);
  await page.keyboard.press('Space', { delay: 120 });
  await expect(page.locator('#caption')).toContainText('WrenHa! Gets you every time');
  await film(39);
  await expect(page.locator('#caption')).toContainText('WrenIf you ever get lost in there');
  await film(48.5);
  await expect(page.locator('#caption')).toContainText('TomasDid I ever find them?');
  // It waits for the player to reach out, and nobody answers before that.
  const wait = (steps: number) => page.evaluate((n) => { const f = window.__game.scene.film!; for (let i = 0; i < n; i++) f.update(0.05); return f.time; }, steps);
  const at = await wait(100);
  expect(await wait(20)).toBe(at);
  await expect(page.locator('#hint')).toHaveText('Press any arrow to reach out');
  await page.keyboard.down('ArrowLeft');
  expect(await wait(20)).toBeGreaterThan(at);
  await page.keyboard.up('ArrowLeft');
  await film(62.5);
  await expect(page.locator('#caption')).toContainText('WrenEvery time.');
  await film(95.5);
  await expect(page.locator('#words')).toContainText('Tomas went looking for Wren37times.');
  await film(99);
  await expect(page.locator('#words em.on')).toHaveText('Every one of them was you.');
  await film(109.3);
  await expect(page.locator('#words strong')).toHaveText('0');
  await film(115.5);
  await expect(page.locator('#caption')).toContainText("Morning! I'm Wren.");
  await film(119.5);
  await expect(page.locator('#caption')).toContainText('TomasDo you know the one about the carnival?');
  // The game's first line, and now it is clear who asked for it.
  await film(124);
  await expect(page.locator('#caption')).toContainText('WrenYou want the carnival one again?');
  await film(138);
  await expect.poll(() => page.evaluate(() => window.__game.scene.sim.def.id)).toBe('again-tomorrow');
  await film(4);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window.__game.audio as unknown as { mood: string }).mood)).toBe('record');
  await film(8.5);
  await expect(page.locator('#words')).toHaveText('He forgot my name.');
  await film(16);
  await expect(page.locator('#words')).toHaveText('He never forgot to look for me.');
  expect(await scenery(page)).toEqual({ chapters: '1', lost: [] });
  await film(400);
  // What it is, how to visit, and where to find help. It stays until the player is done.
  await expect(page.getByRole('heading', { name: 'About dementia' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Help for families, near you' })).toHaveAttribute('href', /^https:\/\/www\.alzint\.org/);
  await page.getByRole('button', { name: 'Back to the title' }).click();
  await expect(page.getByText('You have been here before')).toBeVisible();
  expect(await saved(page)).toMatchObject({ room: 0, falls: 0, attempt: 0, finished: true });
});

test('standing still when lost brings somebody', async ({ page }) => {
  await open(page, { room: 19, attempt: 0, falls: 5 });
  await enter(page, 'Continue');
  await expect.poll(() => page.evaluate(() => !!window.__game.scene.film?.locked), { timeout: 25_000 }).toBe(true);
  await expect(page.locator('#caption')).toContainText('There you are', { timeout: 20_000 });
});

test('the intro plays through by itself and hands over control', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page);
  await enter(page, 'Come in');
  // A first story says what it is, and nothing about what it is about.
  await expect(page.locator('#words')).toHaveClass(/on/, { timeout: 15_000 });
  await expect(page.locator('#words')).toContainText('more than a jumping game');
  await expect(page.locator('#words em')).toHaveClass(/on/, { timeout: 10_000 });
  await expect(page.locator('#caption')).toContainText('the carnival one again', { timeout: 15_000 });
  await expect(page.locator('#caption')).toContainText('Close your eyes', { timeout: 20_000 });
  await expect(page.locator('#caption')).toContainText('a whole carnival', { timeout: 60_000 });
  await expect(page.locator('#card')).toHaveClass('on', { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 30_000 }).toBe('play');
});

test('the title gives nothing away, follows the player through the story, and has settings', async ({ page }) => {
  await open(page, { room: 17, attempt: 0, falls: 12, finished: true });
  const place = () => page.evaluate(() => { const s = window.__game.scene; return { chapter: s.backdrop.chapter, somebody: s.hero.img.visible || s.pal.shown || s.balloon.visible }; });
  expect(await place()).toEqual({ chapter: 4, somebody: false });
  // Every letter of the title falls in from above, the last ones too.
  const falling = await page.evaluate(() => [...document.querySelectorAll('.letter')].map((l, i) => {
    for (const a of l.getAnimations()) { a.pause(); a.currentTime = 150 + i * 60 + 130; }
    const y = new DOMMatrix(getComputedStyle(l).transform).f;
    for (const a of l.getAnimations()) a.play();
    return y < -40;
  }));
  expect(falling).toEqual(Array(16).fill(true));
  const quiet = /dementia|illness|visiting|hospital|grandpa|tomas|wren|chapter|12/i;
  await expect(page.locator('#menu')).not.toContainText(quiet);
  await expect(page.locator('#menu')).toContainText('Made by NVEN');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#menu')).not.toContainText(quiet);
  await page.getByLabel('Less motion').check();
  await page.keyboard.press('Escape');
  // With less motion, the way in is only a fade.
  await enter(page, 'Continue');
  expect((await saved(page)).settings.reducedMotion).toBe(true);
  expect(await page.evaluate(() => window.__game.scene.sim.def.chapter)).toBe(4);
});

test('pause holds the world still, saves settings, and can skip a room', async ({ page }) => {
  await open(page, { room: 1, attempt: 0 });
  await enter(page, 'Continue');
  await page.keyboard.press('Escape');
  const tick = () => page.evaluate(() => window.__game.scene.sim.state.tick);
  const before = await tick();
  await page.waitForTimeout(300);
  expect(await tick()).toBe(before);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Slower game').check();
  expect((await saved(page)).settings.slow).toBe(true);
  // Escape goes back one sign at a time.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Skip this room' }).click();
  await expect.poll(async () => (await saved(page)).room).toBe(2);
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
  test('a thumb that slips still holds its button, and slides between left and right', async ({ page }) => {
    await open(page, { room: 1, attempt: 1 });
    await page.getByRole('button', { name: 'Continue' }).tap();
    await expect(page.locator('#touch')).toBeVisible();
    const held = () => page.evaluate(() => { const { left, right, jump } = window.__game.controls.read(); return [left, right, jump].map(Number).join(''); });
    const right = await point(page, 'right'), left = await point(page, 'left');
    await page.locator('[data-input=right]').dispatchEvent('pointerdown', right);
    expect(await held()).toBe('010');
    const move = (to: object) => page.locator('body').dispatchEvent('pointermove', { ...right, ...to });
    await move({ clientX: 420, clientY: 60 });
    expect(await held()).toBe('010');
    await move(left);
    expect(await held()).toBe('100');
    await page.locator('body').dispatchEvent('pointerup', right);
    expect(await held()).toBe('000');
  });
  test('a falling step and a fall are felt, unless vibration is off', async ({ page }) => {
    await page.addInitScript(() => { const felt: unknown[] = []; Object.assign(window, { felt }); navigator.vibrate = (p) => { felt.push(p); return true; }; });
    await open(page);
    const felt = () => page.evaluate(() => (window as unknown as { felt: number[][] }).felt.map((p) => p.length));
    await page.getByRole('button', { name: 'Settings' }).tap();
    await expect(page.getByLabel('Vibration')).toBeChecked();
    await page.getByRole('button', { name: 'Done' }).tap();
    await page.getByRole('button', { name: 'Come in' }).tap();
    await skipIntro(page);
    await page.locator('[data-input=right]').dispatchEvent('pointerdown', await point(page, 'right'));
    // One short buzz for the step, then the longer one for the fall.
    await expect.poll(felt, { timeout: 15_000 }).toEqual(expect.arrayContaining([1, 3]));
    const count = await page.evaluate(() => { const g = window.__game, w = window as unknown as { felt: unknown[] }; g.save.settings.buzz = false; const n = w.felt.length; g.buzz('tumble'); return w.felt.length - n; });
    expect(count).toBe(0);
  });
  test('one stray tap does not lose a story scene, and the buttons are away while it plays', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Come in' }).tap();
    await skipForeword(page, async () => { for (let i = 0; i < 2; i++) await page.locator('#stage').dispatchEvent('pointerdown'); });
    await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
    await expect(page.locator('#touch')).toBeHidden();
    await page.evaluate(() => window.__game.hint(''));
    await page.locator('#stage').dispatchEvent('pointerdown');
    await expect(page.locator('#hint')).toHaveText('Tap again to skip');
    expect(await page.evaluate(() => window.__game.scene.mode)).toBe('film');
    await page.locator('#stage').dispatchEvent('pointerdown');
    await expect.poll(() => page.evaluate(() => window.__game.scene.mode)).not.toBe('film');
    await expect(page.locator('#touch')).toBeVisible();
  });
  test('playing asks for the whole screen, held sideways, and leaving it pauses', async ({ page }) => {
    await page.addInitScript(() => {
      const asked: string[] = []; Object.assign(window, { asked });
      ScreenOrientation.prototype.lock = async (to: string) => { asked.push(to); };
    });
    await open(page, { room: 1, attempt: 1 });
    await page.getByRole('button', { name: 'Continue' }).tap();
    await expect.poll(() => page.evaluate(() => [!!document.fullscreenElement, ...(window as unknown as { asked: string[] }).asked])).toEqual([true, 'landscape']);
    await expect(page.locator('#touch')).toBeVisible();
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.locator('#menu')).toContainText('Take a moment');
  });
});
test.describe('on an upright phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the game lies on its side, fills the phone, and can be played', async ({ page }) => {
    // As on an iPhone, which cannot turn the page or fill the screen.
    await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
    await open(page, { room: 1, attempt: 1 });
    const stage = (await page.locator('#stage').boundingBox())!;
    expect(Math.round(stage.width)).toBe(390);
    expect(stage.height).toBeGreaterThan(690);
    // The way in starts from the balloon, which hangs near the top right of the picture.
    const from = await page.evaluate(() => window.__game.menu.balloon());
    expect(from.x).toBeGreaterThan(0.6); expect(from.x).toBeLessThan(1);
    expect(from.y).toBeGreaterThan(0); expect(from.y).toBeLessThan(0.45);
    await page.getByRole('button', { name: 'Continue' }).tap();
    await expect(page.locator('#touch')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__game.scene.mode)).toBe('play');
    const x = () => page.evaluate(() => window.__game.scene.sim.state.player.x), was = await x();
    await page.locator('[data-input=right]').dispatchEvent('pointerdown', await point(page, 'right'));
    await expect.poll(x).toBeGreaterThan(was + 10);
  });
});
async function point(page: Page, name: string) {
  const b = (await page.locator(`[data-input=${name}]`).boundingBox())!;
  return { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, pointerId: 5, bubbles: true };
}
