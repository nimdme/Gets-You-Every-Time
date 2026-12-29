import { expect, test, type Page } from '@playwright/test';
import replays from '../replays.json' with { type: 'json' };
import { HELLO, LAST } from '../../src/content/cues.ts';
import type { Game } from '../../src/game.ts';
import type { Input } from '../../src/core/types.ts';

declare global { interface Window { __game: Game } }
type Saved = { attempt: number; replay: [string, number][] };
// ids with a / are the way through on another try, which the unit tests play
const rooms = Object.entries(replays as unknown as Record<string, Saved>).filter(([id]) => !id.includes('/'));

const nr = (id: string) => rooms.findIndex(([name]) => name === id);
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
    if (Object.keys(s).length) localStorage.setItem('visiting-hours', JSON.stringify({ version: 3, ...s }));
  }, save);
  await page.goto('/?lite');
  await expect(page.locator('#menu button').first()).toBeVisible();
}
async function enter(page: Page, name: string) {
  await page.getByRole('button', { name }).click();
  await expect(page.locator('#menu')).toBeHidden();
}
async function skipIntro(page: Page) {
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
  await expect.poll(async () => { await page.locator('#stage').dispatchEvent('pointerdown'); return page.evaluate(() => window.__game.scene.mode); }).toBe('play');
}
async function skipForeword(page: Page, skip: () => Promise<void>) {
  await expect(page.locator('#words')).toHaveClass(/on/, { timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7)).toBe(true);
  await skip();
  await expect(page.locator('#words')).not.toHaveClass(/on/);
  expect(await page.evaluate(() => window.__game.scene.mode)).toBe('film');
}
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
      g.scene.haste = !i ? 1 : g.scene.script.length > 3000 ? 6 : 3; // still tick by tick, so going faster changes nothing
      g.play(false);
      // the saved route doesn't stop at the still water, that has its own tests
      delete g.scene.sim.def.stillWater;
      // and it was found with every trick awake, so he has heard it all before
      for (const line of Object.keys(g.scene.sim.def.hush ?? {})) g.told.add(line as never);
      g.scene.sim.state.hush = 0;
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

test('the moment on the word that holds comes once, and never keeps anybody who tries again', async ({ page }) => {
  const room = nr('words');
  await open(page, { room, attempt: 1, falls: 1 });
  const seen = await page.evaluate((room) => {
    const g = window.__game, s = g.scene as any, still = { left: false, right: false, jump: false }, out: string[] = [];
    g.save.room = room; g.play(false); s.scene.pause();
    const step = (n: number) => { for (let i = 0; i < n; i++) { s.script = [still]; g.captions.tick(1 / 60); s.update(0, 1000 / 60); } };
    for (const go of ['first', 'again']) {
      for (let i = 0; i < 900 && s.mode !== 'play'; i++) step(1);
      const b = s.sim.state.blocks.find((q: any) => q.id === 'e'), p = s.sim.state.player;
      Object.assign(p, { x: b.x + 60, y: b.y - 40, vx: 0, vy: 0, grounded: false });
      // the lantern from the first fall may lift him on the way down
      for (let i = 0; i < 200 && p.on !== 'e'; i++) step(1);
      step(1); out.push(`${go}: ${p.on} ${s.mode}`);
      let n = 0; for (; n < 1800 && s.mode === 'film'; n++) step(1);
      out.push(s.mode, n < 900 ? 'in time' : `after ${n / 60} s`);
      s.react({ type: 'fall' }); step(60);
    }
    return out;
  }, room);
  expect(seen).toEqual(['first: e film', 'play', 'in time', 'again: e play', 'play', 'in time']);
});

test('his cap is red in every chapter, whichever way round his coat is', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__game?.scene?.mode === 'title');
  const caps = await page.evaluate(async () => {
    const s = (window as any).__game.scene, { makeTextures, PLAYER_ART } = await import('/src/art/textures.ts' as string), out: string[] = [];
    s.game.loop.stop();
    for (const chapter of [1, 2, 3, 4, 5]) {
      for (const key of s.textures.getTextureKeys()) if (key.startsWith('player.')) s.textures.remove(key);
      makeTextures(s, chapter);
      for (const key of ['player.idle', 'player.in.idle']) if (s.textures.exists(key)) {
        const c = s.textures.get(key).getSourceImage(), k = c.width / PLAYER_ART.w, [r, g, b] = c.getContext('2d').getImageData(28 * k, 18 * k, 1, 1).data;
        out.push(`${chapter} ${key} ${r > 180 && g < 100 && b < 100 ? 'red' : [r, g, b]}`);
      }
    }
    return out;
  });
  expect(caps).toEqual(['1 player.idle red', '2 player.idle red', '3 player.idle red', '4 player.idle red', '4 player.in.idle red', '5 player.idle red', '5 player.in.idle red']);
});
test('whatever can knock him over can be seen', async ({ page }) => {
  for (const id of ['cold-wind', 'ducks', 'the-watch']) {
    const room = nr(id);
    await open(page, { room, attempt: 1, falls: 1 });
    const unseen = await page.evaluate((room) => {
      const g = window.__game, s = g.scene as any, bad: string[] = [];
      g.save.room = room; g.play(false); s.scene.pause();
      for (let i = 0; i < 1500 && s.mode !== 'play'; i++) s.update(0, 1000 / 60);
      for (let i = 0; i < 900; i++) {
        s.script = [{ left: false, right: false, jump: false }]; s.update(0, 1000 / 60);
        s.sim.def.hazards.forEach((h: any, n: number) => {
          const { v, letters } = s.hazards.views[n], at = s.sim.spot(n);
          if (at?.hurts && at.k > 0.1 && (!v.visible || v.alpha < 0.5 || (letters && v.list.length !== letters.length))) bad.push(`${h.id} at ${i}`);
        });
      }
      return bad;
    }, room);
    expect(unseen, id).toEqual([]);
  }
});

test('a duck gives way under him, makes waves and settles, and the rules never notice', async ({ page }) => {
  await open(page, { room: nr('ducks'), attempt: 1, floated: true });
  await enter(page, 'Continue');
  const seen = await page.evaluate(() => {
    const s = window.__game.scene as any;
    s.game.loop.stop();
    let clock = performance.now();
    const step = (n: number, each = () => {}) => { for (let i = 0; i < n; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); each(); } };
    for (let i = 0; i < 300 && s.mode !== 'play'; i++) step(1);
    // corks would only knock him off
    s.sim.state.tick = 0;
    const b = s.sim.state.blocks.find((q: any) => q.id === 'c'), p = s.sim.state.player, ride = s.rides.get('c'), high = () => Math.max(...[...s.water.h].map(Math.abs));
    s.script = Array.from({ length: 2000 }, () => ({ left: false, right: false, jump: false }));
    Object.assign(p, { x: b.x + 26, y: b.y - 110, vx: 0, vy: 200, grounded: false });
    let dip = 0, wave = 0, off = 0, on = false;
    step(50, () => { dip = Math.max(dip, ride.y); wave = Math.max(wave, high()); on ||= p.on === 'c'; if (p.on === 'c') off = Math.max(off, Math.abs(p.y + 28 - b.y)); });
    const drawn = s.hero.img.y - 1 - p.y - 28 - ride.y;
    // and off into the water
    Object.assign(p, { x: b.x + b.w + 20, y: b.y - 10, vx: 0, vy: 420, grounded: false });
    let drops = 0;
    step(12, () => { drops = Math.max(drops, s.water.drops.length); });
    return { on, dip, wave, off, drawn: Math.abs(drawn), drops };
  });
  expect(seen.on).toBe(true);
  expect(seen.dip).toBeGreaterThan(5);
  expect(seen.wave).toBeGreaterThan(3);
  // where he stands in the rules has not moved, but he is drawn with the duck
  expect(seen.off).toBeLessThan(0.01);
  expect(seen.drawn).toBeLessThan(3);
  expect(seen.drops).toBeGreaterThan(8);
});

// plays by hand, tick by tick. Runs in the page
const byHand = () => {
  const s = window.__game.scene as any;
  s.game.loop.stop();
  let clock = performance.now();
  (window as any).tick = (n: number, each = () => {}) => { for (let i = 0; i < n; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); each(); } };
  for (let i = 0; i < 300 && s.mode !== 'play'; i++) (window as any).tick(1);
};

test('a drum carries him on its skin, and two alike look the same until he lands', async ({ page }) => {
  await open(page, { room: nr('drums'), attempt: 1, floated: true });
  await enter(page, 'Continue');
  await page.evaluate(byHand);
  const seen = await page.evaluate(() => {
    const s = window.__game.scene as any, tick = (window as any).tick, p = s.sim.state.player, i = s.sim.state.drums.findIndex((d: any) => !d.throws), b = s.sim.state.blocks.find((q: any) => q.id === s.sim.state.drums[i].block);
    const still = new Set(s.drums.map((d: any) => d.img.scaleY)).size;
    s.script = Array.from({ length: 300 }, () => ({ left: false, right: false, jump: false }));
    Object.assign(p, { x: b.x + 36, y: b.y - 90, vx: 0, vy: 150, grounded: false });
    let dip = 0, off = 0, apart = 0, there = 0;
    tick(60, () => { dip = Math.max(dip, s.drums[i].dip.at); if (p.on !== b.id || there++ < 2) return; off = Math.max(off, Math.abs(p.y + 28 - b.y)); apart = Math.max(apart, Math.abs(s.hero.img.y - 1 - b.y - s.drums[i].dip.at)); });
    return { still, dip, off, apart };
  });
  expect(seen.still).toBe(1);
  expect(seen.dip).toBeGreaterThan(3);
  expect(seen.off).toBeLessThan(0.01);
  expect(seen.apart).toBeLessThan(5);
});

test('a lantern swings when he runs past, and he wobbles at an edge', async ({ page }) => {
  await open(page, { room: nr('shy-gap'), attempt: 1, floated: true, lanterns: [{ x: 160, y: 370 }] });
  await enter(page, 'Continue');
  await page.evaluate(byHand);
  const seen = await page.evaluate(() => {
    const s = window.__game.scene as any, tick = (window as any).tick, p = s.sim.state.player, row = s.sim.room.solid.findIndex((r: boolean[]) => r[3]), hold = (right: boolean, n: number) => { s.script = Array.from({ length: n }, () => ({ left: false, right, jump: false })); };
    s.sim.lanterns[0].y = row * 30 - 60;
    Object.assign(p, { x: 60, y: row * 30 - 28, vx: 200, vy: 0, grounded: true });
    let most = 0;
    hold(true, 30); tick(30, () => { most = Math.max(most, Math.abs(s.lanternViews[0].rotation)); });
    Object.assign(p, { x: 8 * 30 - 7, y: row * 30 - 28, vx: 0, vy: 0 });
    hold(false, 60); tick(40);
    return { most, frame: s.hero.img.texture.key };
  });
  expect(seen.most).toBeGreaterThan(0.1);
  expect(seen.frame).toMatch(/teeter/);
});

test('nothing lies under the music of the still water, the last scene and the credits', async ({ page }) => {
  await open(page, { room: nr('good-words'), attempt: 1, floated: true });
  await enter(page, 'Continue');
  const air = await page.evaluate(() => {
    const g = window.__game as any, { audio } = g, out: Record<string, number> = { room: audio.air };
    audio.setMood('still'); out.water = audio.air;
    audio.setMood('tune'); out.after = audio.air;
    for (const film of ['ending', 'credits'] as const) { audio.setMood('tune'); g.scene[film](12, () => {}); out[film] = audio.air; }
    audio.setMood('record'); out.record = audio.air;
    return out;
  });
  expect(air.room).toBeGreaterThan(0);
  expect(air.after).toBe(air.room);
  expect([air.water, air.ending, air.credits, air.record]).toEqual([0, 0, 0, 0]);
});

test('a new room is never seen before it has been drawn', async ({ page }) => {
  await open(page, { room: nr('shy-gap'), attempt: 1, falls: 1 });
  await enter(page, 'Continue');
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
    // hand in hand on the ground, but when he jumps the child stays with Wren
    const keys = (left: boolean, right: boolean, n: number, jump = false) => Array.from({ length: n }, (_, i) => ({ left, right, jump: jump && i % 40 < 12 }));
    s.script = [...keys(false, true, 40), ...keys(true, false, 90, true), ...keys(false, true, 90, true), ...keys(false, false, 30)];
    let apartAtWorst = 0, strayed = 0, held = 0, flew = 0;
    for (let i = 0; i < 250; i++) {
      step();
      const o = s.mirrorOld, k = s.mirrorKid, hand = (who: any, at: number) => who.x + (at - who.originX * 150) * who.scaleX * (who.texture.getSourceImage().width / 150);
      if (s.holding >= 1) { held++; apartAtWorst = Math.max(apartAtWorst, Math.abs(o.y - k.y), Math.abs(hand(o, 64) - hand(k, 62))); }
      if (!s.sim.state.player.grounded) { flew++; strayed = Math.max(strayed, Math.abs(k.x - s.pal.x), s.holding); }
    }
    return { before, began, after, apart: Math.round(apart), mode: s.mode, turned: s.cameras.main.rotation, holding: held > 40 && apartAtWorst < 4, alone: flew > 40 && strayed < 1 };
  });
  expect(seen).toEqual({ before: { truth: 0, old: false, kid: false, plain: true }, began: 'film', after: { truth: 1, old: true, kid: true, plain: false }, apart: 44, mode: 'play', turned: 0, holding: true, alone: true });
});

for (const there of [true, false]) test(`the still water has music of its own${there ? '' : ', and does without it if it cannot be fetched'}`, async ({ page }) => {
  if (!there) await page.route('**/water*.mp3*', (r) => r.fulfill({ status: 404 }));
  await open(page, { room: rooms.findIndex(([id]) => id === 'who-is-that'), attempt: 0 });
  await enter(page, 'Continue');
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 15_000 }).toBe('play');
  await page.evaluate(() => {
    const s = window.__game.scene as any, p = s.sim.state.player;
    p.x = 26.5 * 30; p.y = 13 * 30 - 28; p.vx = p.vy = 0;
    s.pal.feet.place(p.x - 40, 13 * 30);
  });
  const music = () => page.evaluate(() => { const a = (window.__game.scene as any).host.audio; return [a.mood, a.piece?.name ?? '', !!a.piece?.source]; });
  await expect.poll(music).toEqual(there ? ['still', 'water', true] : ['hush', '', false]);
  await page.evaluate(() => (window.__game.scene as any).film.skip());
  expect(await music()).toEqual(['tune', '', false]);
  // the browser reports the missing file
  if (!there) problems.set(page, problems.get(page)!.filter((m) => !m.includes('404')));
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
  await open(page, { room: nr('every-trick'), attempt: 0, falls: 9 });
  await enter(page, 'Continue');
  await page.evaluate(() => window.__game.advance());
  for (let film = 0; film < 2; film++) {
    await expect.poll(() => page.evaluate(() => (window.__game.scene.film?.time ?? 0) > 0.7), { timeout: 15_000 }).toBe(true);
    for (let tap = 0; tap < 2; tap++) await page.locator('#stage').dispatchEvent('pointerdown');
  }
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode), { timeout: 15_000 }).toBe('play');
  expect(await saved(page)).toMatchObject({ room: nr('again'), falls: 9, chapterDone: 1 });
  expect(await scenery(page)).toEqual({ chapters: '2', lost: [] });
});

test('the ending counts the real falls, cannot be skipped by accident, and starts everything over', async ({ page }) => {
  await open(page, { room: nr('last-step'), attempt: 0, falls: 37 });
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
  const wait = (steps: number) => page.evaluate((n) => { const f = window.__game.scene.film!; for (let i = 0; i < n; i++) f.update(0.05); return f.time; }, steps);
  const at = await wait(100);
  expect(await wait(20)).toBe(at);
  await expect(page.locator('#hint')).toHaveText('Press any arrow to reach out');
  await page.keyboard.down('ArrowLeft');
  expect(await wait(20)).toBeGreaterThan(at);
  await page.keyboard.up('ArrowLeft');
  await film(68);
  await expect(page.locator('#caption')).toContainText('WrenEvery time.');
  await film(99);
  await expect(page.locator('#words')).toContainText('Grandpa Tomas went looking for Wren37times in his memories.');
  await film(104);
  await expect(page.locator('#words em.on')).toHaveText('Every one of them was you.');
  await film(114.5);
  await expect(page.locator('#words strong')).toHaveText('0');
  const talk = LAST.DAYS[2] + HELLO;
  for (const [at, line] of [
    ...LAST.DAYS.map((d) => [d + HELLO + 0.9, "WrenMorning! I'm Wren."] as const), [talk + 4.1, 'TomasDo you know the one about the carnival?'],
    [talk + 8.5, 'WrenI know it by heart.'], [talk + 13.3, 'TomasWould you tell it to me?'], [talk + 17.5, 'WrenYou want the carnival one again?'], [LAST.STORY + 6, 'WrenSo. Picture a field in the pouring rain'],
  ] as const) { await film(at); await expect(page.locator('#caption')).toContainText(line); }
  await film(LAST.END + 0.5);
  await expect.poll(() => page.evaluate(() => window.__game.scene.sim.def.id)).toBe('again-tomorrow');
  await film(4);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window.__game.audio as unknown as { mood: string }).mood)).toBe('record');
  await film(8.5);
  await expect(page.locator('#words')).toHaveText('You forgot my name.');
  await film(14.4);
  await expect(page.locator('#words')).toContainText('You never forgot to look for me,');
  await expect(page.locator('#words em')).not.toHaveClass(/on/);
  await film(16.6);
  await expect(page.locator('#words em.on')).toHaveText('Grandpa.');
  expect(await scenery(page)).toEqual({ chapters: '1', lost: [] });
  await film(400);
  await expect(page.getByRole('heading', { name: 'About dementia' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Help for families, near you' })).toHaveAttribute('href', /^https:\/\/www\.alzint\.org/);
  await page.getByRole('button', { name: 'Back to the title' }).click();
  await expect(page.getByText('You have been here before')).toBeVisible();
  await expect(page.getByRole('button', { name: 'About' })).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.locator('.log')).toContainText('TomasDid I ever find them?');
  expect(await saved(page)).toMatchObject({ room: 0, falls: 0, attempt: 0, finished: true });
});

test('the credits have real fireworks', async ({ page }) => {
  await open(page, { room: nr('last-step'), attempt: 0 });
  await enter(page, 'Continue');
  const heard = await page.evaluate(async () => {
    const g = window.__game, s = g.scene as any, a = g.audio as any, real: number[] = [], small: string[] = [];
    a.start();
    s.ending(3, () => {}); s.film.skip(); s.script = [];
    for (let i = 0; i < 100 && !a.bank; i++) await new Promise((r) => setTimeout(r, 50));
    const firework = a.firework.bind(a), play = a.play.bind(a);
    a.firework = (far: number, pan: number) => { real.push(far); firework(far, pan); };
    a.play = (name: string) => { small.push(name); play(name); };
    for (let i = 0; i < 34 * 20; i++) s.film?.update(0.05);
    return { sounds: a.bank ? Object.keys(a.bank.sounds).length : 0, near: real.filter((f) => f < 0.6).length, far: real.filter((f) => f >= 0.6).length, old: small.filter((n) => n === 'burst').length };
  });
  expect(heard.sounds).toBe(8);
  expect(heard.near).toBeGreaterThan(3);
  expect(heard.old).toBe(0);
});

test('the opening has the same fireworks', async ({ page }) => {
  await open(page);
  const heard = await page.evaluate(async () => {
    const g = window.__game, s = g.scene as any, a = g.audio as any, said: string[] = [];
    a.start(); a.readyFireworks();
    for (let i = 0; i < 100 && !a.bank; i++) await new Promise((r) => setTimeout(r, 50));
    for (const name of ['firework', 'rocket', 'play'] as const) { const was = a[name].bind(a); a[name] = (...q: any[]) => { said.push(name === 'play' ? q[0] : name); was(...q); }; }
    s.game.loop.stop();
    s.intro(false, () => {});
    for (let i = 0; i < 31 * 20 && s.film; i++) s.film.update(0.05);
    return { ready: !!a.bank, up: said.filter((n) => n === 'rocket').length, bang: said.filter((n) => n === 'firework').length, old: said.filter((n) => n === 'burst' || n === 'whistle').length };
  });
  expect(heard).toEqual({ ready: true, up: 5, bang: 5, old: 0 });
});

test('a save from before the drums came keeps its place', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('visiting-hours', JSON.stringify({ version: 1, room: 18, attempt: 2, falls: 7, heard: [['duck.fish', 6]] })); } });
  await page.goto('/?lite');
  await enter(page, 'Continue');
  await expect.poll(() => page.evaluate(() => window.__game.scene.sim.def.id)).toBe('empty-wheel');
  expect(await page.evaluate(() => window.__game.save)).toMatchObject({ falls: 7, heard: expect.arrayContaining([['duck.fish', nr('ducks')]]) });
});

test('standing still when lost brings somebody', async ({ page }) => {
  await open(page, { room: nr('lost'), attempt: 0, falls: 5 });
  await enter(page, 'Continue');
  await expect.poll(() => page.evaluate(() => !!window.__game.scene.film?.locked), { timeout: 25_000 }).toBe(true);
  await expect(page.locator('#caption')).toContainText('There you are', { timeout: 20_000 });
});

test('the intro plays through by itself and hands over control', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page);
  await enter(page, 'Come in');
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
  await open(page, { room: nr('under-snow'), attempt: 0, falls: 12, finished: true });
  const place = () => page.evaluate(() => { const s = window.__game.scene; return { chapter: s.backdrop.chapter, somebody: s.hero.img.visible || s.pal.shown || s.balloon.visible }; });
  expect(await place()).toEqual({ chapter: 4, somebody: false });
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
  await enter(page, 'Continue');
  expect((await saved(page)).settings.reducedMotion).toBe(true);
  expect(await page.evaluate(() => window.__game.scene.sim.def.chapter)).toBe(4);
});

test('pause holds the world still, saves settings, and can skip a room', async ({ page }) => {
  await open(page, { room: nr('shy-gap'), attempt: 0 });
  await enter(page, 'Continue');
  await page.keyboard.press('Escape');
  const tick = () => page.evaluate(() => window.__game.scene.sim.state.tick);
  const before = await tick();
  await page.waitForTimeout(300);
  expect(await tick()).toBe(before);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Slower game').check();
  expect((await saved(page)).settings.slow).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Skip this room' }).click();
  await expect.poll(async () => (await saved(page)).room, { timeout: 30_000 }).toBe(2);
});

for (const id of ['the-watch', 'words', 'who-is-that', 'lost', 'ana', 'drums', 'wrong-drums', 'inside-out', 'good-words', 'every-trick', 'runaway', 'again', 'big-wheel', 'one-more-ride']) test(`skipping ${id} still says everything the story needs`, async ({ page }) => {
  const room = rooms.findIndex(([name]) => name === id);
  await open(page, { room, attempt: 0 });
  await enter(page, 'Continue');
  const seen = await page.evaluate(async () => {
    const { KEEP } = await import(/* @vite-ignore */ '/src/content/' + 'story.ts');
    const g = window.__game, s = g.scene as any, def = s.sim.def, room = g.save.room, said: string[] = [];
    const need = [...Object.values(def.opening ?? {}), ...def.traps.flatMap((t: any) => t.actions).flatMap((a: any) => a.line ? [a.line] : []), ...(def.stillWater ? ['home.who', 'home.tall'] : [])].filter((l: any) => KEEP.has(l));
    const show = g.captions.onShow; g.captions.onShow = (l) => { said.push(l); show(l); };
    s.game.loop.stop();
    let clock = performance.now();
    const step = () => { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); g.tick(1 / 60); };
    for (let i = 0; i < 300 && s.mode !== 'play'; i++) step();
    said.push(...g.save.heard.map(([l]) => l) as any);
    s.skipRoom();
    let n = 0;
    for (; n < 60 * 120 && g.save.room === room && !(s.film && def.chapter !== 5 && !s.sim.def.endless && g.save.chapterDone === def.chapter); n++) step();
    return { missing: need.filter((l: any) => !said.includes(l)), needed: need.length > 0, moved: g.save.room - room };
  });
  expect(seen).toEqual({ missing: [], needed: true, moved: 1 });
});

test('E goes on to the next thing that is said when a room is skipped', async ({ page }) => {
  await open(page, { room: nr('every-trick'), attempt: 0 });
  await enter(page, 'Continue');
  const said = await page.evaluate(() => {
    const g = window.__game, s = g.scene as any, lines: string[] = [], show = g.captions.onShow;
    g.captions.onShow = (l) => { lines.push(l); show(l); };
    s.game.loop.stop();
    let clock = performance.now(), n = 0;
    const step = () => { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); };
    for (let i = 0; i < 300 && s.mode !== 'play'; i++) step();
    s.skipRoom();
    const room = g.save.room;
    for (; n < 60 * 60 && g.save.room === room && !s.film; n++) { step(); if (n % 30 === 0 && s.mode === 'flying') s.nextLine(); }
    return { lines, secs: n / 60 };
  });
  expect(said.lines).toEqual(expect.arrayContaining(['rain', 'all.glove']));
  expect(said.secs).toBeLessThan(16);
});

test('?end plays only the credits, and leaves the save alone', async ({ page }) => {
  await open(page, { room: nr('ducks'), attempt: 2, falls: 12, heard: [['duck.start', nr('ducks')]] });
  const before = await page.evaluate(() => localStorage.getItem('visiting-hours'));
  await page.goto('/?lite&end');
  await expect(page.locator('#menu')).not.toContainText(/dementia|tomas|wren|grandpa/i);
  await page.getByRole('button', { name: 'Watch the credits' }).click();
  await expect.poll(() => page.evaluate(() => window.__game.scene.sim.def.id)).toBe('again-tomorrow');
  await page.evaluate(() => { const s = window.__game.scene as any; s.game.loop.stop(); s.script = []; const f = s.film; for (let i = 0; i < 160 * 20 && s.film === f; i++) f.update(0.05); s.game.loop.wake(); });
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  expect(await page.evaluate(() => localStorage.getItem('visiting-hours'))).toBe(before);
});

test('the music does not stop when he takes the hand', async ({ page }) => {
  await open(page, { room: nr('last-step'), attempt: 0, falls: 3 });
  await enter(page, 'Continue');
  const seen = await page.evaluate(async ({ WAIT, TRUTH }) => {
    const s = window.__game.scene as any, a = window.__game.audio as any, out: [number, string | undefined][] = [];
    s.game.loop.stop();
    s.ending(3, () => {});
    const f = s.film;
    f.time = WAIT - 1;
    for (let i = 0; i < 30; i++) f.update(0.05);
    for (let i = 0; i < 100 && !a.piece?.source; i++) await new Promise((r) => setTimeout(r, 50));
    await a.unpacked.get('found');
    f.hold = null;
    while (f.time < TRUTH + 1) { f.update(0.05); out.push([f.time, a.piece?.name]); }
    // it was ready, so it starts at its first note
    await new Promise((r) => setTimeout(r, 0));
    return { before: out.filter(([t]) => t < TRUTH).map(([, n]) => n), after: out.at(-1)![1], going: !!a.piece?.source };
  }, { WAIT: LAST.WAIT, TRUTH: LAST.TRUTH });
  expect(new Set(seen.before)).toEqual(new Set(['waiting']));
  expect(seen).toMatchObject({ after: 'found', going: true });
});

test('says how to float until he does it', async ({ page }) => {
  await open(page, { room: nr('shy-gap'), attempt: 0 });
  await enter(page, 'Continue');
  await expect.poll(() => page.evaluate(() => window.__game.scene.mode)).toBe('play');
  await page.evaluate(() => { const s = window.__game.scene as any; s.react({ type: 'teach' }); });
  await expect(page.locator('#teach')).toHaveClass(/\bon\b/);
  await expect(page.locator('#teach')).toContainText('Hold jump in the air');
  await page.waitForTimeout(1500);
  await expect(page.locator('#teach')).toHaveClass(/\bon\b/);
  await page.keyboard.down('Space');
  await expect.poll(async () => { await page.keyboard.up('Space'); await page.waitForTimeout(60); await page.keyboard.down('Space'); await page.waitForTimeout(700); return (await saved(page)).floated; }, { timeout: 15_000 }).toBe(true);
  await expect(page.locator('#teach')).not.toHaveClass(/\bon\b/);
});

test('the history loses more and more, and gives it back to those who wait', async ({ page }) => {
  const lines = ['intro.2', 'intro.4', 'step.start', 'horses', 'draw.build', 'coat', 'wheel.top', 'light.sky'];
  await open(page, { room: nr('last-step'), attempt: 1, heard: [['promise', 0], ...lines.map((id) => [id, 0]), ['mid.again', nr('again')], ['duck.fish', nr('ducks')]] });
  await enter(page, 'Continue');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'History' }).click();
  const log = page.locator('.log');
  await expect(log.locator('h3')).toHaveText([/The Funhouse/, /The Midway/]);
  await expect(log).toContainText("stay where you are. I'll come and find you");
  const all = await log.locator('.lost').count();
  expect(all).toBeGreaterThan(7);
  const empty = log.locator('.lost', { has: page.locator('.blank') }).first();
  await expect(empty).toHaveAccessibleName('an empty line');
  await empty.hover();
  await expect(empty).not.toHaveAccessibleName('an empty line');
  await expect(page.locator('.note')).toHaveText('You just have to give it a minute.');
  await expect(log).not.toContainText(/Tomas|Wren/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toContainText('Take a moment');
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
    await open(page, { room: nr('shy-gap'), attempt: 1 });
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
    await open(page, { room: nr('shy-gap'), attempt: 1 });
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
    await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
    await open(page, { room: nr('shy-gap'), attempt: 1 });
    const stage = (await page.locator('#stage').boundingBox())!;
    expect(Math.round(stage.width)).toBe(390);
    expect(stage.height).toBeGreaterThan(690);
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

// Phaser draws one texture at a time on phones, and only there, so this cannot be seen on a desktop
test('a phone is not given too much to draw or to play', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' })).newPage();
  await page.addInitScript(() => {
    const all: AudioContext[] = [], Real = window.AudioContext;
    Object.assign(window, { sounds: all, AudioContext: class extends Real { constructor(o?: AudioContextOptions) { super(o); all.push(this); } } });
  });
  await page.goto('/');
  await page.locator('#menu button').first().click();
  // the menu has a sound of its own, which must go back to sleep
  await expect.poll(() => page.evaluate(() => (window as any).sounds.map((c: AudioContext) => c.state).sort().join())).toBe('running,suspended');
  const calls = await page.evaluate((room) => {
    const g = window.__game, s = g.scene as any, r = s.game.renderer;
    s.game.loop.stop();
    let n = 0, clock = performance.now();
    for (const k of ['drawElements', 'drawArrays']) r.gl[k] = () => { n++; };
    g.save.room = room; g.save.attempt = 1; g.play(false);
    for (let i = 0; i < 90; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); n = 0; r.preRender(); s.game.scene.render(r); r.postRender(); }
    return n;
  }, nr('ducks'));
  expect(calls).toBeGreaterThan(10);
  expect(calls).toBeLessThan(90);
});
