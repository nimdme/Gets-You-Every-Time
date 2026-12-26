import type Phaser from 'phaser';
import { RES } from '../art/textures.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

// each letter in a box from 0 to 1
type Path = [number, number][];
const LETTERS: Record<string, Path[]> = {
  N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
  V: [[[0, 0], [0.5, 1], [1, 0]]],
  E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.78, 0.5]]],
};
const W = 104, H = 138, GAP = 56, TOP = 206, WIRE = 128, EVERY = 19.5;
const RED = 0xcf4b45, DEEP = 0x7c2836, CREAM = 0xfbe6c2, WARM = 0xffdf9a;
// when the letters come down, when they light up, and when all of it does
const DROP = 0.35, LIGHT = 1.35, ALL = 3.05;
// when all of it is on, counted from the start of the scene
export const LIT = ALL;

interface Bulb { x: number; y: number; at: number; glow: Phaser.GameObjects.Image }
interface Letter { box: Phaser.GameObjects.Container; lamps: Phaser.GameObjects.Graphics; bulbs: Bulb[]; x: number }

// The maker's name as a sign at the fair: it comes down on its ropes, swings, and lights up bulb by bulb.
export function makersSign(s: RoomScene, name: string) {
  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const all = put(s.add.container(0, 0).setDepth(60)), wire = s.add.graphics(), wide = name.length * W + (name.length - 1) * GAP, left = 480 - wide / 2;
  const halo = s.add.image(480, TOP + H / 2, 'glow').setScale(9 / RES, 4.6 / RES).setAlpha(0);
  const words = s.add.text(480, 78, 'Made with love by', { fontFamily: 'Alegreya, Georgia, serif', fontStyle: 'italic 500', fontSize: '27px', color: '#fff3dc', resolution: RES }).setOrigin(0.5).setAlpha(0);
  all.add([halo, wire, words]);
  let count = 0;
  const letters = [...name].map((ch, n): Letter => {
    const box = s.add.container(0, 0), body = s.add.graphics(), lamps = s.add.graphics(), paths = LETTERS[ch] ?? [], bulbs: Bulb[] = [];
    const at = ([x, y]: [number, number]) => [(x - 0.5) * W, y * H + TOP - WIRE] as const;
    const line = (size: number, colour: number, shift = 0) => {
      body.lineStyle(size, colour).fillStyle(colour);
      for (const path of paths) path.forEach((q, i) => { const [x, y] = at(q); body.fillCircle(x, y + shift, size / 2); if (i) { const [a, b] = at(path[i - 1]!); body.lineBetween(a, b + shift, x, y + shift); } });
    };
    line(43, 0x120a1a, 5); line(41, CREAM); line(34, DEEP); line(28, RED);
    for (const path of paths) for (let i = 1; i < path.length; i++) {
      const [a, b] = at(path[i - 1]!), [x, y] = at(path[i]!), steps = Math.round(Math.hypot(x - a, y - b) / EVERY);
      for (let k = i > 1 || path[0]![1] === 0.5 ? 1 : 0; k <= steps; k++) {
        const u = k / steps, glow = s.add.image(a + (x - a) * u, b + (y - b) * u, 'glow').setScale(0.42 / RES).setAlpha(0);
        bulbs.push({ x: glow.x, y: glow.y, at: 0, glow });
      }
    }
    for (const b of bulbs) b.at = LIGHT + (count++) * 0.02;
    box.add([body, ...bulbs.map((b) => b.glow), lamps]);
    all.add(box);
    return { box, lamps, bulbs, x: left + W / 2 + n * (W + GAP) };
  });
  const string = s.add.graphics(), balloon = s.add.image(0, 0, 'home.balloon').setOrigin(0.5, 0.86).setScale(1.25 / RES).setAlpha(0);
  all.add([string, balloon]);
  let flashed = false;

  // t from the moment it starts. out goes from 0 to 1 at the end
  return (t: number, out: number, time: number): void => {
    const calm = s.calm, flash = Math.max(0, 1 - Math.max(0, t - ALL) / 0.9) * (t >= ALL ? 1 : 0), sag = (x: number) => 22 * Math.sin(((x + 60) / 1080) * Math.PI);
    all.setPosition(s.left, s.top).setAlpha(1 - out);
    words.setAlpha(ramp(t, 0, 0.9)).setY(78 - (calm ? 0 : 8 * (1 - ramp(t, 0, 1.2))));
    wire.clear().lineStyle(3, 0x6f5a72, ramp(t, 0, 0.5)).beginPath();
    for (let i = 0; i <= 40; i++) { const x = -60 + i * 27; if (i) wire.lineTo(x, WIRE - 12 + sag(x)); else wire.moveTo(x, WIRE - 12 + sag(x)); }
    wire.strokePath();
    letters.forEach((l, n) => {
      const u = Math.max(0, t - DROP - n * 0.17), bounce = calm ? 0 : Math.exp(-u * 3.6) * Math.cos(u * 9.5), y = WIRE - 12 + sag(l.x) - 430 * (calm ? 0 : bounce > 0 && u < 0.17 ? bounce : 0.16 * bounce);
      const swing = calm ? 0 : Math.exp(-u * 0.75) * Math.sin(u * 3.6 + n * 0.5) * 0.12 + Math.sin(time * 1.1 + n * 0.8) * 0.012;
      l.box.setPosition(l.x, y).setRotation(swing).setAlpha(calm ? ramp(t, 0.2, 1.2) : u > 0 ? 1 : 0);
      const c = Math.cos(swing), k = Math.sin(swing);
      for (const side of [-0.42, 0.42]) { const hx = side * W, hy = TOP - WIRE - 8; wire.lineStyle(2.4, 0xa9875d, l.box.alpha).lineBetween(l.x + hx, u > 0 || calm ? Math.min(y, WIRE - 12 + sag(l.x + hx)) : 0, l.x + hx * c - hy * k, y + hx * k + hy * c); }
      l.lamps.clear();
      l.bulbs.forEach((b, i) => {
        const on = ramp(t, b.at, b.at + 0.12), chase = calm ? 1 : 0.8 + 0.2 * Math.sin(time * 6 - (i + n * 7) * 0.9), bright = on * (t < ALL ? 0.85 : chase), size = 5 + 2.2 * Math.max(0, 1 - Math.abs(t - b.at - 0.1) / 0.16) * on + flash * 1.6;
        l.lamps.fillStyle(0x3a1420, 1).fillCircle(b.x, b.y, 6.2).fillStyle(on > 0.05 ? 0xfff3d0 : 0x8d6a5c, on > 0.05 ? 0.55 + 0.45 * bright : 0.8).fillCircle(b.x, b.y, size);
        if (on > 0.05) l.lamps.fillStyle(0xffffff, 0.8 * bright).fillCircle(b.x - 1.4, b.y - 1.6, 1.7);
        b.glow.setAlpha(bright * 0.8 + flash * 0.2).setScale((0.42 + 0.16 * ramp(t, ALL - 0.2, ALL) + flash * 0.25) / RES).setTint(WARM);
      });
    });
    halo.setAlpha(0.32 * ramp(t, LIGHT, ALL) + 0.55 * flash);
    if (t > ALL && !flashed) { flashed = true; if (!calm) for (const l of letters) { s.fx.spark(s.left + l.x, s.top + TOP + H / 2, 12); } }
    // the balloon comes up and is tied to the last letter, as on the title
    const up = calm ? ramp(t, 1.6, 2.6) : ramp(t, 1.5, 3.6), last = letters.at(-1)!, knot = { x: last.x + W / 2 + 6, y: last.box.y + TOP - WIRE + 2 }, sway = calm ? 0 : Math.sin(time * 1.2) * 7;
    const bx = knot.x + 24 + sway + (calm ? 0 : (1 - up) * -120), by = calm ? knot.y - 62 : 620 + (knot.y - 62 - 620) * up;
    balloon.setPosition(bx, by).setAngle(sway * 0.9).setAlpha(calm ? up : 1);
    const tied = ramp(t, 3.2, 3.6), ex = bx - 10 + (knot.x - bx + 10) * tied, ey = by + 62 + (knot.y - by - 62) * tied;
    string.clear().lineStyle(1.8, 0xfff0d7, calm ? up : 0.95).beginPath().moveTo(bx, by);
    for (let i = 1; i <= 12; i++) { const k = i / 12; string.lineTo(bx + (ex - bx) * k + Math.sin(k * Math.PI) * 6, by + (ey - by) * k); }
    string.strokePath();
  };
}
