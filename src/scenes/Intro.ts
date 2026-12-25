import Phaser from 'phaser';
import { PAPER, RES, seeded, sketch } from '../art/textures.ts';
import type { LineId } from '../content/story.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const LENGTH = 35;
const GROUND = 420;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Said once, in the dark, before a first story. It must not hint at what the story is about. */
export function foreword(s: RoomScene, done: () => void): Film {
  const { stage, host } = s;
  stage.setVisible(true);
  return new Film(9.6, [
    { at: 0.5, run: () => host.words('This is more than a jumping game.', '', '', false, "It's a story. Take your time, and read what you're told.\nIf you miss something, pause, and it will be there.") },
    { at: 2.4, run: () => host.lastWords(true) },
    { at: 8.4, run: () => host.words() },
  ], (_, secs) => {
    s.aim(secs, true, { x: 420, y: 300 });
    stage.clear().fillStyle(0x0d0816, 1).fillRect(s.left - 20, s.top - 20, 1000, 580);
    s.draw(1, secs, true);
  }, () => { host.words(); done(); });
}

/**
 * The opening: a drawing draws itself, its balloon lifts off the page, and a
 * small figure follows it out of a dark room, across a wet field at night, to
 * where a carnival unfolds like a paper book.
 *
 * SPOILER: the chair, the clock and the slow way he stands are not a child's.
 */
export function intro(s: RoomScene, done: () => void): Film {
  const { audio, captions } = s.host;
  const { backdrop: sky, hero, balloon, stage, keepsake, paperGlow, field } = s;
  const say = (id: LineId) => () => captions.say(id);
  const dust = seeded(31), specks = Array.from({ length: 34 }, () => [dust(), dust(), dust()] as const);
  const drops = Array.from({ length: 110 }, () => [dust(), dust(), dust()] as const);
  hero.setDepth(62);
  balloon.setDepth(63);
  stage.setVisible(true);
  keepsake.setTexture('drawing.live').setVisible(true);
  Object.assign(sky, { night: 1, moon: 0, lights: 0, poles: 0, rise: 0, wheel: 0, spin: 0 });
  sketch(s, 0);
  let drawn = 0, lit = 0, scratch = 0, wet = 0;

  const rocket = (at: number, x: number, y: number, colour: number) => [
    { at: at - 0.55, run: () => audio.play('whistle') },
    { at, run: () => { s.fx.firework(s.left + x, s.top + y, colour); audio.play('burst'); } },
  ];
  return new Film(LENGTH, [
    { at: 0, run: () => hero.settle(385, 425) },
    { at: 3.9, run: say('intro.0') },
    { at: 5.5, run: () => { keepsake.setTexture('drawing.empty'); audio.play('paper'); } },
    { at: 8, run: say('intro.1') },
    { at: 9.4, run: () => audio.play('door') },
    { at: 15.4, run: () => { hero.setDepth(10); hero.settle(150, GROUND); } },
    { at: 16.4, run: say('intro.2') },
    { at: 21.9, run: say('intro.3') },
    { at: 24, run: () => audio.setMood('tune') },
    { at: 26.7, run: say('intro.4') },
    ...[24.2, 24.6, 25, 25.4, 25.8].map((at, i) => ({ at, run: () => { audio.play('paper'); s.fx.confetti(s.left + 130 + i * 175, s.top + 420, 7); } })),
    ...rocket(26.2, 480, 130, 0), ...rocket(27, 800, 100, 1), ...rocket(27.6, 610, 175, 2), ...rocket(28.5, 350, 95, 1), ...rocket(29.3, 730, 150, 0),
    { at: 30, run: () => { captions.clear(); s.host.card('Chapter One', 'The Funhouse'); } },
  ], (t, secs) => {
    const g = stage.clear(), calm = s.calm;
    const outside = t >= 15.4;

    // ---- The sky and the carnival, waiting behind the dark.
    sky.moon = ramp(t, 18, 20.6) * (1 - ramp(t, 27, 30));
    sky.poles = ramp(t, 20.6, 22.4);
    sky.lights = ramp(t, 22, 25.8);
    sky.rise = ramp(t, 24, 27.6);
    sky.wheel = ramp(t, 24.2, 28.6);
    sky.spin = ramp(t, 25, 28) * (1 + 4 * (1 - ramp(t, 27, 32)));
    sky.night = 1 - ramp(t, 26, 31);
    const bulbs = Math.floor(sky.lights * 26);
    if (bulbs > lit) { lit = bulbs; if (lit % 2) audio.chime(lit >> 1); }
    const ground = ramp(t, 23.4, 25.4);
    for (const o of s.world) if ('setAlpha' in o && !s.benchGlows.includes(o as Phaser.GameObjects.Image)) (o as Phaser.GameObjects.Image).setAlpha(ground);
    field.setVisible(outside && ground < 1).setAlpha(1 - ground);

    s.view.zoom = calm || !outside ? 1 : 1.34 - 0.34 * ramp(t, 20.5, 29.5);
    s.aim(secs, true, { x: mix(420, 480, ramp(t, 16, 24)), y: mix(300, 270, ramp(t, 20, 29)) });
    const ox = s.left, oy = s.top;
    field.setPosition(ox - 60, GROUND - 22);

    if (!outside) room(t, secs, ox, oy);
    else {
      // ---- The field. Rain, then a clear sky and a moon.
      const rain = ramp(t, 15.4, 16) * (1 - ramp(t, 18, 20));
      if (rain > 0) {
        if ((wet -= secs) < 0) { wet = 0.42; audio.play('rain'); }
        for (const [a, b, c] of drops.slice(0, calm ? 40 : 110)) {
          const fall = (b + t * (0.9 + c * 0.5)) % 1, x = ox + ((a * 1100 - fall * 90) % 1000), y = oy + fall * 560 - 20;
          g.lineStyle(1.2, 0xbfc4ef, (0.16 + c * 0.24) * rain).lineBetween(x, y, x - 3.2, y + 15 + c * 9);
          if (fall > 0.76) g.lineStyle(1, 0xbfc4ef, 0.3 * rain).strokeEllipse(x, GROUND + 14 + c * 50, 14 * (fall - 0.76) * 4, 3 * (fall - 0.76) * 4);
        }
      }
      const star = (t - 20.1) / 0.7;
      if (star > 0 && star < 1) for (let i = 0; i < 9; i++) g.lineStyle(2.4 - i * 0.2, 0xfff1d6, (1 - i / 9) * Math.sin(star * Math.PI)).lineBetween(ox + 250 + star * 300 - i * 11, oy + 70 + star * 85 - i * 3.1, ox + 250 + star * 300 - (i + 1) * 11, oy + 70 + star * 85 - (i + 1) * 3.1);

      // He follows the balloon until the moon is behind him, then stops to look.
      const walk = ramp(t, 15.6, 21) * 0.85 + Math.min(1, Math.max(0, (t - 15.6) / 5.4)) * 0.15;
      const up = Math.max(0, t - 29.6) ** 2 * 52, tug = ramp(t, 28.9, 29.6);
      const x = mix(150, 640, walk), y = GROUND - up;
      const bx = mix(mix(265, 712, walk), x + 7, tug) + Math.sin(t * 1.4) * 9 * (1 - tug), by = mix(330 + Math.sin(t * 1.9) * 9, GROUND - 78, tug) - up;
      const frame = tug > 0.5 ? 'hang' : walk < 1 ? hero.runFrame() : 'idle';
      hero.update({ frame, x: x + Math.sin(t * 2.6) * Math.min(12, up * 0.1), y, face: 1, scale: 1.15, tilt: up > 0 ? Math.cos(t * 2.6) * 0.1 : 0 }, secs, t, calm);
      balloon.setVisible(true).setPosition(bx, by).setScale(1.05 / RES).setAlpha(1).setAngle(Math.sin(t * 1.3) * 5);
      s.glow.setVisible(true).setPosition(bx, by).setAlpha(0.75);
      if (up > 0 && !calm && Math.random() < secs * 16) s.fx.spark(x, y - 8, 1);

      // The doorway's light, fading from his eyes.
      const bloom = 1 - ramp(t, 15.4, 17.4);
      if (bloom > 0) g.fillStyle(0xffe9c0, bloom).fillRect(ox - 20, oy - 20, 1000, 580);
    }
    s.draw(1, secs, true);
  }, () => {
    sky.settle();
    keepsake.setVisible(false);
    paperGlow.setVisible(false);
    field.setVisible(false);
    stage.setVisible(false).clear();
    hero.setDepth(10);
    balloon.setDepth(5);
    captions.clear();
    s.host.card();
    audio.setMood('tune');
    done();
  });

  /** The dark room, up to the moment the light takes over. */
  function room(t: number, secs: number, ox: number, oy: number): void {
    const g = stage, calm = s.calm;
    const open = ramp(t, 9.4, 12), push = ramp(t, 13.7, 15.4) ** 2;
    g.fillStyle(0x0d0816, 1).fillRect(ox - 20, oy - 20, 1000, 580);

    // The drawing draws itself, line by line.
    const lines = ramp(t, 0.9, 4.9) * 0.4 + Math.min(1, Math.max(0, (t - 0.9) / 4)) * 0.6;
    if (lines > drawn && t < 5.5) {
      drawn = lines;
      sketch(s, lines);
      if ((scratch -= secs) < 0 && lines < 0.99) { scratch = 0.09 + Math.random() * 0.12; audio.play('crayon'); }
    }
    const settle = ramp(t, 6.4, 8.8), lamp = ramp(t, 0.2, 1.4);
    const size = mix(2.5, 0.52, settle), px = ox + mix(480, 290, settle), py = oy + mix(290, 245, settle);
    paperGlow.setVisible(true).setPosition(px, py).setScale((mix(9, 3.2, settle) * (1 + (calm ? 0 : Math.sin(t * 9) * 0.006))) / RES).setAlpha(lamp * mix(0.42, 0.3, settle) * (1 - push));
    keepsake.setPosition(px, py + (calm ? 0 : Math.sin(t * 1.2) * 1.5 * (1 - settle))).setScale(size / PAPER.res).setRotation(-0.035).setAlpha(lamp * (1 - settle * 0.35) * (1 - push));

    // The doorway, its glow, and the light it throws across the floor.
    const zoom = 1 + push * 9, cx = 610, floor = 430;
    const w = (4 + 86 * open) * zoom, h = 190 * zoom, bottom = floor + (270 - floor + h / 2) * push, left = cx + (480 - cx) * push - w / 2;
    if (open > 0) {
      for (let i = 9; i > 0; i--) g.fillStyle(0xffcf8a, 0.022 * open).fillRoundedRect(ox + left - i * 9 * zoom, oy + bottom - h - i * 8 * zoom, w + i * 18 * zoom, h + i * 8 * zoom, 14 + i * 5);
      for (let i = 0; i < 7; i++) {
        const spread = 1 + i * 0.16;
        g.fillStyle(0xffd996, 0.042 * open).fillPoints([[left, bottom], [left + w, bottom], [left + w - 60 * open + i * 13, 560], [left - 250 * open * spread, 560]].map(([x, y]) => new Phaser.Math.Vector2(ox + x!, oy + y!)), true);
      }
      g.fillStyle(0xffe9c0, Math.min(1, open * 1.6)).fillRect(ox + left, oy + bottom - h, w, h);
      // Dust turning in the light.
      for (const [a, b, c] of specks) {
        const x = left - 230 * open * a + w * 0.8, y = 180 + ((b * 330 - t * (5 + c * 9)) % 330 + 330) % 330;
        g.fillStyle(0xffe9c0, (0.15 + 0.35 * Math.abs(Math.sin(t * 0.9 + c * 9))) * open * (1 - push)).fillCircle(ox + x + Math.sin(t * 0.5 + a * 9) * 12, oy + y, 0.8 + c * 1.3);
      }
    }
    const seen = ramp(t, 7.2, 9.6), chair = seen * (1 - push);
    g.lineStyle(6, 0x3a2948, chair).lineBetween(ox + 362, oy + 350, ox + 362, oy + 428).lineBetween(ox + 362, oy + 402, ox + 404, oy + 402).lineBetween(ox + 402, oy + 402, ox + 402, oy + 428);

    // The balloon trembles, comes off the page, waits by the chair, and leaves by the door.
    const free = ramp(t, 5.5, 6.6), wait = ramp(t, 6.3, 9), go = ramp(t, 10.4, 13);
    const bx = mix(mix(575, 470, wait), 616, go), by = mix(mix(207, 175, free), 270, wait) + Math.sin(t * 2) * 7 * free - Math.sin(go * Math.PI) * 34 + go * 22;
    balloon.setVisible(t > 5.5).setPosition(ox + bx, oy + by).setScale((1.35 - go * 0.45) / RES).setAlpha(1 - ramp(t, 12.9, 13.4)).setAngle(Math.sin(t * (free < 1 ? 22 : 1.6)) * (free < 1 ? 4 : 5));
    s.glow.setVisible(false);

    // Only once it is leaving does he stand, slowly, and follow.
    const walk = Math.max(0, Math.min(1, (t - 12.1) / 1.9));
    const frame = t < 11.2 ? 'sit' : t < 12.1 ? 'rest' : walk < 1 ? hero.runFrame() : 'idle';
    hero.update({ frame, x: ox + 385 + walk * 222, y: oy + 429 - walk * 2, face: 1, scale: 1.9 - walk * 0.45, alpha: seen * (1 - ramp(t, 14, 14.8)) }, secs, t, calm);
  }
}
