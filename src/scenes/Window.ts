import type Phaser from 'phaser';
import { RES, seeded, WINDOW } from '../art/textures.ts';
import type { Sky } from '../content/cues.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const FLOOR = 318, MID = WINDOW.x + WINDOW.w / 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// Outside, with a place, a size and a speed of its own for every drop and flake
const scattered = seeded(83);
const BITS = Array.from({ length: 130 }, () => ({ x: scattered(), y: scattered(), z: scattered(), p: scattered() }));
// how far a drop on the glass has run: it sticks, then slips
const slip = (k: number) => k + Math.sin(k * Math.PI * 8) / 27;

// This is all behind the wall, you see it through the hole in the window.
export function windowGlass(s: RoomScene, falls: number) {
  const image = (key: string, x: number, y: number, size = 1) => s.add.image(x, y, key).setScale(size / RES);
  const box = s.add.container(0, 0);
  const day = image('home.day', WINDOW.x, WINDOW.y).setOrigin(0), night = image('home.night', WINDOW.x, WINDOW.y).setOrigin(0).setAlpha(0);
  const rim = image('ch5.rim', MID, 214, 0.62).setTint(0x8f86b8).setAlpha(0), wire = s.add.graphics().setAlpha(0);
  const bulbs = Array.from({ length: 13 }, (_, i) => { const u = (i + 0.5) / 13; return image('ch5.bulb', WINDOW.x + u * WINDOW.w, 104 + Math.sin(((u * 2) % 1) * Math.PI) * 20, 1.1).setAlpha(0); });
  const random = seeded(29);
  const lights = Array.from({ length: Math.min(60, falls) }, (_, i) => ({ v: image('glow', WINDOW.x + 12 + random() * (WINDOW.w - 24), 150 + random() * 150, 0.13 + random() * 0.17).setAlpha(0), at: i, p: random() * 6 }));
  const lost = image('balloon', 560, 330, 0.8).setOrigin(0.5, 0.23).setAlpha(0);
  const small = image('player.idle', 330, FLOOR, 1.05).setOrigin(0.5, 58 / 62).setAlpha(0);
  const tall = image('tall.idle', 260, FLOOR, 0.95).setOrigin(0.5, 106 / 112).setAlpha(0), lamp = image('lantern', 0, 0, 0.7).setAlpha(0), glow = image('glow', 0, 0, 1.6).setAlpha(0);
  const pair = image('pair', MID, FLOOR + 3, 1.12).setOrigin(0.5, 130 / 134).setAlpha(0), theirs = image('home.balloon', 0, 0, 0.95).setOrigin(0.5, 44 / 50).setAlpha(0);
  const string = s.add.graphics().setAlpha(0), water = s.add.graphics(), ground = s.add.graphics();
  box.add([day, ground, night, rim, wire, ...bulbs, ...lights.map((l) => l.v), lost, glow, small, tall, lamp, string, theirs, pair, water]);
  wire.lineStyle(1.4, 0x4a4168).beginPath();
  for (let i = 0; i <= 40; i++) { const u = i / 40, x = WINDOW.x + u * WINDOW.w, y = 101 + Math.sin(((u * 2) % 1) * Math.PI) * 20; if (i) wire.lineTo(x, y); else wire.moveTo(x, y); }
  wire.strokePath();

  // t starts at his first words, truth when they touch (negative until then), dusk is 0 by day and 1 at night
  return { box, update(t: number, truth: number, dusk: number, time: number, weather: Sky | 'plain' = 'plain'): void {
    const calm = s.calm, seen = ramp(truth, 0.3, 2.6) * (1 - ramp(truth, 36, 40)), asked = ramp(t, 31.5, 33.5);
    night.setAlpha(dusk);
    day.setTint(weather === 'rain' ? 0x929cb2 : weather === 'snow' ? 0xdbe4f6 : weather === 'leaves' ? 0xffdfb4 : 0xffffff);
    season(ground, weather);
    const lit = Math.max(ramp(t, 1, 5) * 0.45 * (1 - asked), seen) * dusk;
    rim.setAlpha(lit * 0.6).setRotation(calm ? 0 : time * 0.1);
    wire.setAlpha(Math.max(lit, 0.2 * dusk));
    bulbs.forEach((b, i) => b.setAlpha(lit * (calm ? 0.9 : 0.8 + 0.2 * Math.sin(time * 2 + i * 1.7))));
    lights.forEach((l) => {
      const on = ramp(t, 12.4 + (l.at / Math.max(8, lights.length)) * 5, 13.4 + (l.at / Math.max(8, lights.length)) * 5);
      l.v.setAlpha(on * dusk * (0.55 + 0.45 * seen) * (calm ? 0.8 : 0.75 + 0.25 * Math.sin(time * 1.4 + l.p)));
    });

    const walk = ramp(t, 0.6, 5), look = t > 5 && t < 6 ? -1 : 1, x = mix(312, 430, walk) + 74 * ramp(t, 8.4, 11.4), moving = (t > 0.8 && t < 4.7) || (t > 8.6 && t < 11.2);
    const drop = Math.max(0, t - 11.5) ** 2 * 210, back = t > 17.4, there = back ? ramp(t, 17.4, 19) : 1 - ramp(t, 12.2, 12.6);
    small.setTexture(`player.${back ? 'sit' : drop ? 'fall' : moving ? `run${Math.floor(x / 4.8) % 12}` : t > 6.6 && t < 8.4 ? 'rest' : 'idle'}`)
      .setPosition(back ? MID + 10 : x, FLOOR + (back ? 0 : Math.min(drop, 90))).setScale(((back ? -1 : look) * 1.05) / RES, 1.05 / RES).setAlpha(ramp(t, 0, 1.4) * there * (1 - asked) * 0.95);
    lost.setPosition(520 + 26 * Math.sin(t * 0.9), 330 - ramp(t, 5.6, 12) * 300).setAlpha(ramp(t, 5.6, 6.6) * (1 - ramp(t, 10.5, 12)));
    const come = ramp(t, 18.2, 22.6), wx = mix(262, MID - 34, come), on = ramp(t, 18, 19) * (1 - asked);
    tall.setTexture(come > 0 && come < 1 ? `tall.walk${Math.floor(wx / 7.4) % 10}` : 'tall.idle').setPosition(wx, FLOOR).setAlpha(on);
    lamp.setPosition(wx + 20, FLOOR - 46).setAlpha(on);
    glow.setPosition(MID, FLOOR - 50).setScale((1.6 + seen * 2.2) / RES).setAlpha(Math.max(on * 0.7, seen * 0.8));
    if (on) glow.setPosition(wx + 20, FLOOR - 42);

    const shake = calm ? 0 : Math.exp(-Math.max(0, truth) * 0.75), wave = (k: number) => Math.sin(time * 7 + k) * 7 * shake;
    const px = MID + wave(0), sway = calm ? 0 : Math.sin(time * 0.9) * 5, hx = px - 46 * 1.12, hy = FLOOR + 3 - 50 * 1.12;
    pair.setPosition(px, FLOOR + 3).setScale((1.12 * (1 + wave(1) * 0.012)) / RES, 1.12 / RES).setAlpha(seen);
    theirs.setPosition(hx - 8 + sway + wave(2) * 0.6, hy - 44).setAngle(sway).setAlpha(seen);
    string.clear().setAlpha(seen).lineStyle(1.4, 0xfff0d7, 0.9).beginPath().moveTo(theirs.x, theirs.y);
    for (let i = 1; i <= 10; i++) { const k = i / 10; string.lineTo(mix(theirs.x, hx, k) + Math.sin(k * Math.PI) * 4, mix(theirs.y, hy, k)); }
    string.strokePath();
    water.clear();
    falling(water, weather, time, calm);
    if (truth < 0 || truth > 40) return;
    if (!calm) for (let i = 0; i < 4; i++) { const k = truth * 0.42 - i * 0.16; if (k > 0 && k < 1) water.lineStyle(2, 0xfff1d6, 0.5 * (1 - k)).strokeEllipse(MID, FLOOR - 40, k * 430, k * 190); }
    for (let i = 0; i < 18; i++) {
      const row = i % 9, w = 20 + ((i * 37) % 44), wx = WINDOW.x + ((((i * 97 + (calm ? 0 : time * (5 + row))) % 420) + 420) % 420) - 30;
      water.lineStyle(1.2, 0xfff1d6, seen * (0.05 + 0.08 * Math.abs(Math.sin(time * 0.8 + i)))).lineBetween(wx, 120 + row * 23, wx + w, 120 + row * 23);
    }
  } };
}

type Pen = Phaser.GameObjects.Graphics;
const { x: X, y: Y, w: W, h: H } = WINDOW;
// what the year does to the hill and the tree
function season(g: Pen, sky: Sky | 'plain'): void {
  g.clear();
  if (sky === 'plain') return;
  const hill = (k: number) => ({ x: X + 300 * k * (1 - k) + W * k * k, y: Y + H - (42 * (1 - k) ** 2 + 168 * k * (1 - k) + 36 * k * k) });
  const cover = (colour: number, alpha: number, deep: number) => {
    g.fillStyle(colour, alpha).beginPath().moveTo(X, hill(0).y);
    for (let i = 1; i <= 24; i++) { const q = hill(i / 24); g.lineTo(q.x, q.y); }
    for (let i = 24; i >= 0; i--) { const q = hill(i / 24); g.lineTo(q.x, Math.min(Y + H, q.y + deep)); }
    g.closePath().fillPath();
  };
  if (sky === 'snow') { cover(0xf3f6fd, 0.92, 90); g.lineStyle(2, 0xf8faff, 0.95).lineBetween(X + 147, Y + H - 118, X + 165, Y + H - 94).lineBetween(X + 185, Y + H - 128, X + 168, Y + H - 103); return; }
  cover(sky === 'sun' ? 0x8fa86a : sky === 'leaves' ? 0xb98a52 : 0x6c7f72, sky === 'rain' ? 0.45 : 0.6, 90);
  // bare branches in the rain, with a few buds
  const crown = sky === 'sun' ? [0x7f9f5c, 0x93b26a] : sky === 'leaves' ? [0xc9713a, 0xdf9a45] : [0x9db184, 0x9db184];
  const size = sky === 'rain' ? 0.16 : 1;
  for (const [i, [dx, dy, r]] of ([[-17, -116, 15], [1, -131, 18], [19, -122, 15], [-7, -108, 13], [11, -109, 13], [2, -120, 14]] as const).entries()) g.fillStyle(crown[i % 2]!, 0.95).fillCircle(X + 166 + dx, Y + H + dy, r * size);
}

function falling(g: Pen, sky: Sky | 'plain', time: number, calm: boolean): void {
  if (sky === 'snow') for (const [i, b] of BITS.slice(0, 80).entries()) {
    const fall = calm ? b.y : (b.y + time * (0.05 + b.z * 0.07)) % 1;
    g.fillStyle(0xffffff, 0.45 + b.z * 0.5).fillCircle(X + b.x * W + (calm ? 0 : Math.sin(time * (0.5 + b.p * 0.6) + i) * 9), Y - 6 + fall * (H + 12), 0.9 + b.z * 1.9);
  }
  if (sky === 'leaves') for (const [i, b] of BITS.slice(0, 16).entries()) {
    const fall = calm ? b.y : (b.y + time * (0.07 + b.z * 0.05)) % 1, a = calm ? b.p * 6 : time * (1 + b.p) + i, x = X + ((b.x * W + (calm ? 0 : time * 16 + Math.sin(a) * 16)) % (W + 20)) - 10, y = Y - 8 + fall * (H + 16);
    const [cx, cy] = [Math.cos(a) * (3 + b.z * 2), Math.sin(a) * (3 + b.z * 2)];
    g.fillStyle(i % 3 ? 0xd98236 : 0xb9532f, 0.95).fillTriangle(x - cx, y - cy, x + cx, y + cy, x - cy * 0.7, y + cx * 0.7).fillTriangle(x - cx, y - cy, x + cx, y + cy, x + cy * 0.7, y - cx * 0.7);
  }
  if (sky !== 'rain') return;
  // far rain is short, faint and slow, near rain is long and quick. It is all blown the same way
  if (!calm) for (const b of BITS) {
    const long = 9 + b.z * 25, fall = (b.y + time * (1 + b.z * 1.1)) % 1, y = Y - 40 + fall * (H + 50), x = X + ((b.x * (W + 60) + (1 - fall) * 46) % (W + 60)) - 10;
    g.lineStyle(0.6 + b.z * 0.8, 0xdfe8fa, 0.1 + b.z * 0.2).lineBetween(x, y, x - long * 0.12, y + long);
  }
  // drops on the glass
  for (const b of BITS.slice(0, 46)) g.fillStyle(0xeaf1ff, 0.2 + b.z * 0.25).fillEllipse(X + b.p * W, Y + b.x * H, 1.6 + b.z * 2.2, 2 + b.z * 2.8);
  for (const [i, b] of BITS.slice(50, 57).entries()) {
    const k = calm ? b.y : (b.y + time * (0.05 + b.z * 0.05)) % 1, at = (q: number) => ({ x: X + ((i + 0.2 + b.x * 0.6) / 7) * W + Math.sin(q * 17 + i) * 3, y: Y + slip(q) * H });
    for (let n = 0; n < 9; n++) { const [p, q] = [at(Math.max(0, k - n * 0.018)), at(Math.max(0, k - (n + 1) * 0.018))]; g.lineStyle(1.7 - n * 0.12, 0xeaf1ff, 0.34 * (1 - n / 9)).lineBetween(p.x, p.y, q.x, q.y); }
    const head = at(k);
    g.fillStyle(0xf4f8ff, 0.7).fillEllipse(head.x, head.y, 3.4, 4.6);
  }
}
