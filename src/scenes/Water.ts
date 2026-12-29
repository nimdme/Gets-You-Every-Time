import type Phaser from 'phaser';

// The surface is a row of small springs, each pulled along by the ones beside it, so a push anywhere runs outwards as waves.
const EVERY = 10, PULL = 0.2, BACK = 0.012, LOSS = 0.035, HIGH = 24, MOST = 150;
const DEEP = 0x2c3560, LIGHT = 0xfff1d6, FOAM = 0xe6eefc;

interface Drop { x: number; y: number; vx: number; vy: number; size: number }
interface Bubble { x: number; y: number; size: number; p: number }
interface Foam { x: number; wide: number; t: number; long: number }
interface Crown { x: number; t: number; power: number; lean: number }

// Phaser cuts every path and circle into triangles again in every frame, which is far too slow for a hundred drops on a phone.
// So everything here that moves is made of a few triangles from the start.
type Pen = Phaser.GameObjects.Graphics;
const ROUND = [6, 8, 10].map((n) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)] as const));
function blob(g: Pen, x: number, y: number, rx: number, ry = rx): void {
  const c = ROUND[rx < 2 ? 0 : rx < 5 ? 1 : 2]!, [ax, ay] = c[0]!;
  for (let i = 1; i < c.length - 2; i++) g.fillTriangle(x + ax * rx, y + ay * ry, x + c[i]![0] * rx, y + c[i]![1] * ry, x + c[i + 1]![0] * rx, y + c[i + 1]![1] * ry);
}
function hoop(g: Pen, x: number, y: number, r: number, thick: number): void {
  const c = ROUND[1]!, a = r - thick / 2, b = r + thick / 2;
  for (let i = 0; i < c.length - 1; i++) { const [px, py] = c[i]!, [qx, qy] = c[i + 1]!; quad(g, x + px * a, y + py * a, x + px * b, y + py * b, x + qx * a, y + qy * a, x + qx * b, y + qy * b); }
}
// a and b are one end of it, c and d the other
function quad(g: Pen, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): void {
  g.fillTriangle(ax, ay, bx, by, cx, cy); g.fillTriangle(bx, by, dx, dy, cx, cy);
}

export class Water {
  readonly y: number;
  private h: Float32Array;
  private v: Float32Array;
  // 0 where there is ground
  private wet: Uint8Array;
  private back: Phaser.GameObjects.Graphics;
  private front: Phaser.GameObjects.Graphics;
  private drops: Drop[] = [];
  private bubbles: Bubble[] = [];
  private foam: Foam[] = [];
  private crowns: Crown[] = [];
  private clock = 0;
  private last = 0;
  private plip: (loud: number) => void;
  calm = false;
  constructor(scene: Phaser.Scene, keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T, y: number, width: number, bottom: number, ground: (x: number) => boolean, plip: (loud: number) => void) {
    this.y = y; this.plip = plip;
    this.h = new Float32Array(Math.ceil(width / EVERY) + 8); this.v = new Float32Array(this.h.length);
    this.wet = Uint8Array.from(this.h, (_, i) => Number(!ground((i - 3) * EVERY)));
    // the top of it is drawn every frame, because it moves
    keep(scene.add.rectangle(-20, y + HIGH, width + 40, bottom - y - HIGH, DEEP, 0.86).setOrigin(0).setDepth(0.5));
    this.back = keep(scene.add.graphics().setDepth(0.5));
    this.front = keep(scene.add.graphics().setDepth(10.6));
  }
  private at(x: number): number { return Math.max(0, Math.min(this.h.length - 1, Math.round(x / EVERY) + 3)); }
  private open(x: number): boolean { return !!this.wet[this.at(x)]; }
  // how far the water has gone up (-) or down (+) here
  level(x: number): number { return this.h[this.at(x)]!; }
  // down is more than 0
  push(x: number, by: number, wide = 24): void {
    if (this.calm) by *= 0.35;
    const mid = this.at(x), n = Math.max(1, Math.round(wide / EVERY));
    for (let i = -n * 2; i <= n * 2; i++) if (this.v[mid + i] !== undefined) this.v[mid + i]! += by * Math.exp(-((i / n) ** 2));
  }
  private drop(x: number, y: number, vx: number, vy: number, size: number): void { if (this.drops.length < MOST) this.drops.push({ x, y, vx, vy, size }); }

  // Something goes in. power: 0 to 1
  splash(x: number, power: number, vx = 0, wide = 14): void {
    const n = Math.round((this.calm ? 0.3 : 1) * (9 + 30 * power)), r = Math.random;
    this.push(x, 4 + 9 * power, 14 + wide);
    this.crowns.push({ x, t: 0, power, lean: Math.max(-1, Math.min(1, vx / 260)) });
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, out = 0.18 + r() * 0.75, speed = (150 + r() * 300) * (0.45 + 0.65 * power);
      this.drop(x + side * wide * (0.4 + r() * 0.6), this.y - 2, side * Math.sin(out) * speed + vx * 0.22, -Math.cos(out) * speed, 1.1 + r() * (1.6 + 1.6 * power));
    }
    this.foam.push({ x, wide: 26 + 58 * power, t: 0, long: 0.9 + power });
    this.gulp(x, Math.round(4 + 12 * power), 16);
  }
  // Something that floats is pushed down, and the water comes up on both sides
  slosh(x: number, half: number, power: number): void {
    const n = Math.round((this.calm ? 0.3 : 1) * (3 + 13 * power)), r = Math.random;
    for (const side of [-1, 1]) {
      this.push(x + side * half, 1.5 + 5.5 * power, 16);
      for (let i = 0; i < n; i++) { const out = 0.35 + r() * 0.8, speed = (110 + r() * 210) * (0.4 + 0.75 * power); this.drop(x + side * (half - 6 + r() * 10), this.y - 2, side * Math.sin(out) * speed, -Math.cos(out) * speed, 1 + r() * (1.2 + power)); }
    }
    this.foam.push({ x, wide: half * 2 + 30 * power, t: 0, long: 0.7 + 0.5 * power });
  }
  drip(x: number, y: number, vx = 0): void { this.drop(x, y, vx + (Math.random() - 0.5) * 30, 20, 1 + Math.random()); }
  // skimming over it
  spray(x: number, dir: number): void { this.push(x, 0.7, 12); if (!this.calm) this.drop(x, this.y - 1, -dir * (30 + Math.random() * 70), -60 - Math.random() * 90, 0.9 + Math.random() * 0.9); }
  gulp(x: number, count: number, wide: number, y = this.y + 20): void {
    for (let i = 0; i < (this.calm ? count / 3 : count) && this.bubbles.length < 70; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * wide * 2, y: y + Math.random() * 46, size: 1 + Math.random() * 2.6, p: Math.random() * 6 });
  }

  private tick(): void {
    const { h, v, wet } = this, n = h.length;
    // at the shore a wave finds only itself, so it comes back
    for (let i = 0; i < n; i++) if (wet[i]) v[i]! += PULL * ((wet[i - 1] ? h[i - 1]! : h[i]!) + (wet[i + 1] ? h[i + 1]! : h[i]!) - 2 * h[i]!) - BACK * h[i]! - LOSS * v[i]!;
    for (let i = 0; i < n; i++) if (wet[i]) h[i] = Math.max(-HIGH + 2, Math.min(HIGH - 6, h[i]! + v[i]!));
  }
  // still: 1 is a mirror
  update(secs: number, time: number, left: number, still: number, floats: { x: number; half: number; alpha: number }[]): void {
    this.clock = Math.min(this.clock + secs, 0.1);
    while (this.clock >= 1 / 60) { this.clock -= 1 / 60; this.tick(); }
    if (still > 0) for (let i = 0; i < this.h.length; i++) { this.h[i]! *= 1 - 0.08 * still; this.v[i]! *= 1 - 0.08 * still; }
    const idle = this.calm ? 0 : 1 - still, top = (x: number) => this.y + this.level(x) + (Math.sin(x * 0.021 + time * 1.3) * 1.2 + Math.sin(x * 0.047 - time * 1.9) * 0.7) * idle;
    const g = this.back.clear(), from = Math.floor((left - 30) / EVERY) * EVERY, to = left + 1000;
    // the water itself, and the light along its edge
    const foot = this.y + HIGH + 0.5;
    g.fillStyle(DEEP, 0.86);
    for (let x = from, y = top(x); x < to; x += EVERY) { const next = top(x + EVERY); quad(g, x, y, x, foot, x + EVERY, next, x + EVERY, foot); y = next; }
    g.lineStyle(2, LIGHT, 0.5).beginPath().moveTo(from, top(from));
    for (let x = from; x <= to; x += EVERY) g.lineTo(x, top(x));
    g.strokePath();
    // a brighter edge on the waves
    for (let x = from; x < to; x += EVERY) { const lift = -this.level(x); if (lift > 2) g.lineStyle(2.4, FOAM, Math.min(0.75, lift / 13)).lineBetween(x, top(x), x + EVERY, top(x + EVERY)); }

    const f = this.front.clear();
    // what floats sits in the water, not on it
    for (const o of floats) {
      f.fillStyle(DEEP, 0.6 * o.alpha);
      for (let i = 0, wx = 0, wy = 0, wd = 0; i <= 10; i++) {
        const bow = Math.sin((i / 10) * Math.PI), x = o.x - o.half + (i / 10) * o.half * 2, y = top(x) + bow * 1.5, deep = Math.max(top(x) + 3, this.y + 6) + bow * 28;
        if (i) quad(f, wx, wy, wx, wd, x, y, x, deep);
        wx = x; wy = y; wd = deep;
      }
      f.lineStyle(2, FOAM, 0.6 * o.alpha).beginPath().moveTo(o.x - o.half, top(o.x - o.half));
      for (let i = 1; i <= 10; i++) { const x = o.x - o.half + (i / 10) * o.half * 2; f.lineTo(x, top(x) + Math.sin((i / 10) * Math.PI) * 1.5); }
      f.strokePath();
    }
    for (const c of this.crowns) {
      c.t += secs;
      // two sheets of water that stand up, lean outwards and fall apart, and a jet from the middle just after
      const k = c.t / (0.34 + 0.2 * c.power), up = Math.sin(Math.min(1, k) * Math.PI) ** 0.8, tall = (24 + 62 * c.power) * up * (this.calm ? 0.5 : 1), wide = 12 + (20 + 26 * c.power) * Math.min(1, k * 1.2);
      // each sheet is a row of thin tongues, long ones in the middle, so its edge is torn like real water
      if (k < 1) for (const side of [-1, 1]) for (let q = 0; q < 6; q++) {
        const u = q / 5, foot = c.x + side * (wide * (0.55 + 0.45 * u) - 4), high = tall * (0.5 + 0.5 * Math.sin((0.25 + u * 0.7) * Math.PI)) * (0.82 + 0.18 * Math.sin(q * 5.1 + c.x)), tip = foot + side * (7 + 26 * k) * (0.5 + u * 0.7) + c.lean * 14, y0 = top(foot) + 5, thick = (5.4 - u * 1.6) * (1 - k * 0.55), bend = foot + side * 2;
        f.fillStyle(FOAM, 0.72 * (1 - k * k));
        for (let i = 0, wl = 0, wr = 0, wy = 0; i <= 6; i++) {
          const m = i / 6, n = 1 - m, mid = n * n * foot + 2 * m * n * bend + m * m * tip, half = n * n * thick + 2 * m * n * thick * 0.6, y = y0 - high * (2 * m * n * 0.62 + m * m);
          if (i) quad(f, wl, wy, wr, wy, mid - half, y, mid + half, y);
          wl = mid - half; wr = mid + half; wy = y;
        }
        blob(f, tip, y0 - high, thick * 0.55);
      }
      if (c.t > 0.17 && c.t - secs <= 0.17 && c.power > 0.3 && !this.calm) for (let i = 0; i < 5 + c.power * 8; i++) this.drop(c.x + (Math.random() - 0.5) * 7 + c.lean * 6, top(c.x), (Math.random() - 0.5) * 34 + c.lean * 40, -(170 + i * 21) * (0.5 + 0.6 * c.power), 5.2 - i * 0.27);
    }
    this.crowns = this.crowns.filter((c) => c.t < 0.6);
    for (const o of this.foam) {
      o.t += secs;
      const k = o.t / o.long, w = o.wide * (0.5 + 0.9 * Math.min(1, k * 1.4));
      for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7 - 0.5, x = o.x + u * w + Math.sin(i * 7.3) * 5; if (!this.open(x - 8) || !this.open(x + 8)) continue; f.fillStyle(FOAM, 0.62 * Math.max(0, 1 - k) * (1 - Math.abs(u))); blob(f, x, top(x) + 1, (6.5 + (i % 3) * 3) * (1 - k * 0.4), 2.1 * (1 - k * 0.5)); }
    }
    this.foam = this.foam.filter((o) => o.t < o.long);
    f.fillStyle(FOAM, 0.6);
    for (const b of this.bubbles) { b.y -= (34 + b.size * 17) * secs; hoop(f, b.x + Math.sin(time * 6 + b.p) * 2.4, b.y, b.size, 1.1); }
    this.bubbles = this.bubbles.filter((b) => b.y > top(b.x) + 2);
    this.last -= secs;
    f.fillStyle(FOAM, 0.92);
    this.drops = this.drops.filter((d) => {
      d.vy += 880 * secs; d.x += d.vx * secs; d.y += d.vy * secs;
      if (d.y > this.y - 10 && !this.open(d.x)) return false;
      if (d.vy > 0 && d.y > top(d.x)) {
        // every drop makes a small ring of its own when it comes back
        this.push(d.x, 0.28 * d.size, 6);
        if (d.size > 1.7 && this.foam.length < 26) this.foam.push({ x: d.x, wide: 7 + d.size * 3, t: 0, long: 0.3 });
        if (this.last <= 0) { this.last = 0.07; this.plip(Math.min(1, d.size / 4)); }
        return false;
      }
      const fast = Math.hypot(d.vx, d.vy) || 1, tail = Math.min(11, fast * 0.024) * (0.6 + d.size * 0.25), ux = d.vx / fast, uy = d.vy / fast;
      f.fillTriangle(d.x - uy * d.size, d.y + ux * d.size, d.x + uy * d.size, d.y - ux * d.size, d.x - ux * tail, d.y - uy * tail);
      blob(f, d.x, d.y, d.size);
      return true;
    });
  }
}
