import type Phaser from 'phaser';
import { makeTextures, RES, seeded } from '../art/textures.ts';
import type { LineId } from '../content/story.ts';
import { ODDITIES } from '../content/oddities.ts';
import { CHAPTERS, ROOMS } from '../content/rooms/index.ts';
import { screens, TILE } from '../core/room.ts';
import type { RoomDef } from '../core/types.ts';
import { Backdrop } from './Backdrop.ts';
import { BESIDE } from './Companion.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const BENCH = 14;
const GROUND = 14 * TILE;
const SEAT = (BENCH + 0.5) * TILE - 4;
/** What is said on the hill at the end of each chapter, and on the road into it. */
const TALK: Record<number, { hill: LineId[]; road?: LineId }> = {
  1: { hill: ['light.sky', 'promise', 'hill.on'] },
  2: { hill: ['hill.word', 'hill.carry', 'hill.late'], road: 'mid.open' },
  // Nobody says anything on this hill.
  3: { hill: [], road: 'wheel.open' },
  4: { hill: ['hill.who', 'hill.plenty'], road: 'off.open' },
  5: { hill: [], road: 'home.open' },
};
const FIRST = 6, GAP = 6.4;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

interface Light { v: Phaser.GameObjects.Container; x: number; size: number; start: number; at: { x: number; y: number } }

/**
 * The end of a chapter, and the way into the next one, in a single unbroken place:
 * the balloon sets him down on a quiet hill, they talk, and then he gets up and
 * walks. The road is built from a seed: one carnival dissolves behind him while
 * the next unfolds ahead, and its last screen is the next chapter's first room.
 */
export function interlude(s: RoomScene, chapter: number, falls: number, next: number, done: () => void): void {
  const { audio, captions } = s.host;
  const into = ROOMS[next]!;
  const flat = '#'.repeat(32), hill = ['', flat, flat, flat, flat];
  // The first screen of the next room, made solid, so that arriving there needs no cut.
  const arrival = into.map.map((l) => l.slice(0, 32).replace(/[a-zPB]/g, (c) => (/[a-z]/.test(c) ? '#' : '.')));
  const shift = 64;
  const map = screens(hill, hill, arrival);
  const row = map.length - 5;
  map[row] = `${map[row]!.slice(0, BENCH).padEnd(BENCH, '.')}P${map[row]!.slice(BENCH + 1).padEnd(map[row]!.length - BENCH - 2, '.')}B`;
  const def: RoomDef = {
    id: 'interlude', chapter, map, traps: [],
    benches: [{ x: BENCH, y: 13 }, ...(into.benches ?? []).filter((b) => b.x < 32).map((b) => ({ x: b.x + shift, y: b.y }))],
  };
  s.load_(def, 0, [], -1, { to: into.chapter, from: 26, until: 60 });
  s.backdrop.lose(ODDITIES[ROOMS[next - 1]!.id]);
  s.staged = true;
  s.balloon.setVisible(false);
  s.mode = 'film';
  audio.setMood(chapter === 3 ? 'clock' : chapter === 4 ? 'found' : 'hush');
  /** After Chapter 4 he is not alone, and no balloon brings him here. */
  const together = chapter >= 4;
  s.pal.show(together);
  s.pal.alpha(1);
  s.pal.place(SEAT - BESIDE, GROUND);

  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const random = seeded(chapter * 97 + 5);
  // One light for each fall. The number is never given.
  const lights: Light[] = Array.from({ length: Math.min(Math.max(falls, 1), 90) }, (_, i) => {
    const v = put(s.add.container(0, 0, [s.add.image(0, 0, 'glow').setScale(1 / RES), s.add.image(0, 0, 'lantern').setScale(0.8 / RES)]).setDepth(-2).setAlpha(0));
    return { v, x: 40 + ((i * 0.381966 + 0.5) % 1) * 880, size: 0.35 + ((i * 0.618) % 1) * 0.65, start: 4 + Math.min(i * 0.2, 6) + (i % 3) * 0.2, at: { x: 0, y: 0 } };
  });
  const lamps: { x: number; glow: Phaser.GameObjects.Image; lit: boolean }[] = [];
  {
    for (let x = 23; x < 62; x += 2 + Math.floor(random() * 3)) {
      const kind = random() < 0.4 ? 'fence' : 'tuft';
      put(s.add.image(x * TILE, GROUND + 1, kind).setOrigin(0.5, 1).setScale((0.8 + random() * 0.4) / RES).setFlipX(random() < 0.5).setDepth(0));
    }
    for (let x = 25; x < 62; x += 7) {
      const px = (x + random() * 2) * TILE;
      put(s.add.image(px, GROUND + 1, 'lamp').setOrigin(0.5, 1).setScale(1 / RES).setDepth(0));
      lamps.push({ x: px, lit: false, glow: put(s.add.image(px, GROUND - 107, 'glow').setScale(1.5 / RES).setDepth(3).setAlpha(0)) });
    }
  }

  const talk = TALK[chapter]!.hill, seat = { x: SEAT, y: GROUND - 5 };
  const drift = (t: number) => {
    for (const l of lights) {
      const k = Math.max(0, t - l.start);
      l.at = { x: l.x + Math.sin(t * 0.8 + l.x) * 9, y: 470 - k * 30 * l.size - 60 * (1 - l.size) };
      l.v.setPosition(s.left + l.at.x, s.top + l.at.y).setScale(l.size).setAlpha(Math.min(1, k));
    }
  };

  const talkEnd = Math.max(11, FIRST + talk.length * GAP + 0.6);
  let clock = 0;
  s.film = new Film(talkEnd, [
    ...talk.map((line, i) => ({ at: FIRST + i * GAP, run: () => captions.say(line) })),
    ...lights.slice(0, 20).map((l, i) => ({ at: l.start, run: () => audio.chime(i) })),
  ], (t, secs) => {
    clock = t;
    s.cover.setAlpha(1 - ramp(t, 0, 1.4));
    s.backdrop.night = 0.92;
    s.view.zoom = s.calm ? 1 : 1.24 - 0.2 * ramp(t, 3, talkEnd);
    s.aim(secs, true, { x: 460, y: 290 - 20 * ramp(t, 1, 9) });
    drift(t);
    // The balloon sets him down, waits to be sure, and goes.
    const down = ramp(t, 0.3, 3), sway = Math.sin(t * 2.4) * 16 * (1 - down);
    const x = seat.x + sway, y = GROUND - 330 * (1 - down) ** 1.2, sat = together || t > 3.7;
    s.hero.update({ frame: t < 3 ? 'hang' : sat ? 'sit' : 'crouch', x: sat ? seat.x : x, y: sat ? seat.y : y, face: 1, tilt: Math.cos(t * 2.4) * 0.12 * (1 - down) }, secs, t, s.calm);
    const away = Math.max(0, t - 3.3) ** 2 * 26;
    if (together) s.pal.update(secs, t, s.calm, 1);
    s.draw(1, secs, true);
    s.balloon.setVisible(!together && away < 460).setPosition(x + 6 + away * 0.25, y - 72 - away).setAngle(Math.cos(t * 2.4) * 6).setScale(1 / RES).setAlpha(1);
    s.glow.setVisible(!together && away < 460).setPosition(s.balloon.x, s.balloon.y).setAlpha(0.7);
  }, () => {
    s.cover.setAlpha(0);
    s.balloon.setVisible(false);
    captions.clear();
    walk();
  });

  function walk(): void {
    const old = s.backdrop, target = into;
    makeTextures(s, target.chapter);
    const coming = new Backdrop(s, target.chapter), dusk = target.dark ?? 0;
    coming.lose(ODDITIES[target.id]);
    coming.fade(1, -31);
    const goal = shift * TILE + s.startX(target), road = goal - seat.x;
    const { number, name } = CHAPTERS[target.chapter]!, line = TALK[target.chapter]?.road;
    /** After the long silence the voice comes back first, and only then the music. */
    const returning = target.chapter === 4;
    const LENGTH = 15.5, LEFT = shift * TILE;
    const from = lights.map((l) => ({ ...l.at }));
    let covered = 0;
    s.film = new Film(LENGTH, [
      { at: 4.4, run: () => { audio.chapter(target.chapter); if (!returning) audio.setMood('tune'); } },
      ...(line ? [{ at: 4.5, run: () => captions.say(line) }] : []),
      { at: 9.6, run: () => audio.setMood('tune') },
      { at: 10.6, run: () => { captions.clear(); s.host.card(number, name); } },
      { at: 14.4, run: () => s.host.card() },
    ], (t, secs) => {
      const time = clock + t, k = ramp(t, 1, 14.6) * 0.45 + Math.min(1, Math.max(0, (t - 1) / 13.6)) * 0.55;
      covered = k * road;
      const x = seat.x + covered, change = ramp(t, 4.2, 10);
      // The view runs a little ahead, and settles exactly where the next room begins.
      s.view.zoom = s.calm ? 1 : mix(1.04, 1, ramp(t, 0, 4));
      s.aim(secs, true, { x: mix(460, LEFT + 480, ramp(t, 0.8, 14.2) * 0.45 + Math.min(1, Math.max(0, (t - 0.8) / 13.4)) * 0.55), y: 270 });
      s.hero.update({ frame: t < 0.5 ? 'sit' : t < 1 ? 'rest' : k < 1 ? s.hero.runFrame() : 'idle', x, y: t < 0.5 ? seat.y : GROUND, face: 1, tilt: k > 0 && k < 1 ? 0.05 : 0 }, secs, time, s.calm);

      if (together) { s.pal.toward(x - BESIDE, GROUND, secs, 9); s.pal.update(secs, time, s.calm, 1); }
      // Behind: folding away. Ahead: rising to meet him.
      old.night = 0.92;
      old.rise = 1 - ramp(t, 3.4, 8);
      old.wheel = 1 - ramp(t, 3, 7.4);
      old.lights = old.full * (1 - ramp(t, 3, 7));
      old.fade(1 - change);
      Object.assign(coming, { night: mix(0.92, dusk, ramp(t, 6.5, 13.5)), rise: ramp(t, 6, 12), wheel: ramp(t, 6.4, 12), lights: coming.full * ramp(t, 7, 11.5), poles: ramp(t, 5.4, 8), spin: 1 + 2 * (1 - ramp(t, 9, 14)) });
      coming.update(time, secs, s.left - LEFT, s.top, 0, s.calm, s.left);

      // His lanterns come along, stretch into a line, and become the next lights overhead.
      lights.forEach((l, i) => {
        const j = ramp(t, 0.6 + (i % 7) * 0.12, 5.5), gone = ramp(t, 8 + (i % 9) * 0.25, 10.5 + (i % 9) * 0.25);
        const across = 60 + ((i + 0.5) / lights.length) * 840;
        l.v.setPosition(s.left + mix(from[i]!.x, across, j), s.top + mix(from[i]!.y, 150 + Math.sin(across * 0.024 + time * 0.9) * 26, j) - gone * 26)
          .setScale(mix(l.size, 0.5, j) * (1 - gone * 0.6)).setAlpha(1 - gone);
      });
      for (const [i, lamp] of lamps.entries()) {
        if (!lamp.lit && x > lamp.x - 45) { lamp.lit = true; audio.chime(i); s.fx.spark(lamp.x, GROUND - 107, 7); }
        if (lamp.lit) lamp.glow.setAlpha(Math.min(1, lamp.glow.alpha + secs * 3));
      }
      s.draw(1, secs, true);
    }, () => {
      old.destroy();
      coming.settle(dusk);
      coming.fade(1);
      s.backdrop = coming;
      captions.clear();
      s.host.card();
      audio.chapter(target.chapter);
      audio.setMood('tune');
      s.film = null;
      done();
    });
  }
}
