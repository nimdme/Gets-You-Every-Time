import type Phaser from 'phaser';
import { PLAYER } from '../core/sim.ts';
import type { Hazard } from '../core/types.ts';
import type { RoomScene } from './RoomScene.ts';
import { ramp } from './Film.ts';

// What happens to him when something gets him. A plain fall has none of this, it is over at once.
// Everybody sees these many times, so: jump skips one, and each kind is quicker the more often it has been seen.
const LENGTH = { mallet: 1.2, nails: 1.15, board: 1.35, ball: 1.25, roller: 1.35, pendulum: 1.2, word: 1.5, dark: 1.15 };
const CALM = 0.55;
const FADE = 0.18;
const MIDDLE = 15; // from his feet up, px
type Star = { x: number; y: number; r: number; turn: number; alpha: number; colour?: number };

export class Knock {
  // how fast the world goes meanwhile
  pace = 0;
  // the last bit of light around him, px
  hole: number | null = null;
  readonly length: number;
  private t = 0;
  private s: RoomScene;
  private kind: keyof typeof LENGTH;
  private index: number;
  private rate: number;
  private dir: number;
  private body: { x: number; y: number; vx: number; vy: number; angle: number; spin: number; size: number };
  private at: { x: number; y: number };
  private g: Phaser.GameObjects.Graphics;
  private ghost = 0;
  private done = new Set<string>();
  private face: number;
  private grip = 0;
  private bounced = 0;

  constructor(s: RoomScene, look: Hazard['look'], index: number, seen: number) {
    const p = s.sim.state.player, h = s.sim.def.hazards![index]!, now = s.sim.spot(index), was = s.sim.spot(index, s.sim.state.tick - 2);
    this.s = s; this.index = index; this.face = p.facing;
    this.kind = look === 'nails' && h.down ? 'board' : look;
    this.rate = 1 + Math.min(0.6, seen * 0.15);
    this.length = (s.calm && look !== 'dark' ? CALM : LENGTH[this.kind]) / this.rate;
    const way = now && was ? Math.sign(now.x - was.x) : 0;
    this.dir = way || -p.facing;
    this.body = { x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h - MIDDLE, vx: 0, vy: 0, angle: 0, spin: 0, size: 1 };
    this.at = { x: this.body.x, y: this.body.y };
    this.g = s.add.graphics().setDepth(32);
    s.world.push(this.g);
    s.hero.setDepth(12);
    this.begin(p.vx);
  }

  private once(name: string, when: boolean, run: () => void): void { if (when && !this.done.has(name)) { this.done.add(name); run(); } }
  private begin(vx: number): void {
    const { s, body: b, dir } = this, { fx } = s, { audio } = s.host;
    if (this.kind === 'dark') return;
    s.host.buzz('shove');
    if (this.kind === 'word') { audio.play('shove'); s.hazards.shatter(this.index, dir * 60); b.vx = dir * 90; b.vy = -90; }
    if (s.calm) { if (this.kind !== 'word') audio.play(this.kind === 'pendulum' ? 'bell' : 'bonk'); b.vx = dir * 60; b.vy = 0; return; }
    s.punch(this.kind === 'word' || this.kind === 'board' || this.kind === 'ball' ? 0.03 : 0.07);
    s.quake(this.kind === 'ball' ? 120 : 260, this.kind === 'mallet' || this.kind === 'roller' ? 0.013 : 0.006);
    switch (this.kind) {
      case 'mallet':
        audio.play('bonk'); audio.play('whoosh'); s.hero.kick(2.6);
        fx.confetti(b.x, b.y, 26); fx.spark(b.x, b.y, 18); fx.ring(b.x, b.y, 1.3, 3);
        Object.assign(b, { vx: dir * 590, vy: -560, spin: dir * 15 });
        break;
      case 'nails':
        audio.play('twang'); s.hero.kick(-2.4); fx.ring(b.x, b.y + MIDDLE, 0.6, 1); fx.spark(b.x, b.y + 12, 8);
        Object.assign(b, { vx: vx * 0.3, vy: -850 });
        break;
      case 'board': audio.play('twang'); s.hero.kick(-1); fx.crumble(b.x - 16, b.y - 24, 40); this.grip = Math.max(-1, Math.min(1, vx / 200)) || 0.6; break;
      case 'ball':
        audio.play('bonk'); s.hero.kick(1.4); fx.spark(b.x, b.y - 12, 8); fx.ring(b.x, b.y - 14, 0.5, 2.4);
        s.hazards.bounce(this.index, -dir * 210, -330); Object.assign(b, { vx: dir * 190, vy: -130 });
        break;
      case 'roller': audio.play('crash'); audio.play('bonk'); s.hero.kick(3); fx.spark(b.x, b.y, 16); s.hazards.numerals(b.x, b.y, dir, true); fx.ring(b.x, b.y, 1.2, 3); break;
      case 'pendulum':
        audio.play('bell'); s.hero.kick(1.6); fx.ring(b.x, b.y, 1.1, 3); fx.spark(b.x, b.y, 14);
        Object.assign(b, { vx: dir * 520, vy: -430, spin: dir * 10 });
        s.hazards.numerals(b.x, b.y, dir);
        break;
    }
  }

  skip(): number { return this.t > 0.2 ? FADE : Infinity; }

  update(real: number): void {
    const secs = real * this.rate, t = (this.t += secs), { s, body: b, kind, dir } = this, calm = s.calm, g = this.g.clear();
    let frame = 'fall', face = this.face, flat = 1, alpha = 1, upright = false;
    if (kind === 'dark') { this.lose(t, secs); return; }
    if (calm) {
      this.pace = 0.6;
      const k = ramp(t, 0, CALM); b.x += b.vx * secs; 
      s.hero.update({ frame: kind === 'word' ? 'rest' : 'idle', x: b.x, y: b.y + MIDDLE, face, alpha: 1 - k }, real, t, true);
      return;
    }
    // everything stops for a moment when it lands, then gets going again
    const stop = kind === 'word' ? 0.12 : kind === 'ball' ? 0.05 : 0.09, flow = t < stop ? 0 : Math.min(1, 0.22 + (t - stop) * 3.2);
    this.pace = kind === 'roller' ? (t < stop ? 0 : 2.8) : kind === 'word' ? flow * 0.6 : flow;
    const dt = secs * flow;
    if (t < 0.2 && kind !== 'word') this.burst(t, kind === 'ball' ? 0.55 : 1);

    const move = (gravity: number, floor: boolean, keep = 0.5) => {
      b.vy += gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt;
      if (!floor || b.vy <= 0) return;
      const y = s.hazards.floorAt(b.x, b.y + MIDDLE * b.size, b.vy * dt + 4);
      if (y === null) return;
      b.y = y - MIDDLE * b.size;
      if (b.vy > 170) { this.bounced++; s.fx.land(b.x, y, Math.min(1, b.vy / 800)); s.host.audio.play('land'); s.hero.kick(0.9); }
      b.vy = b.vy > 170 ? -b.vy * keep : 0; b.vx *= 0.72; b.spin *= 0.7;
    };
    switch (kind) {
      case 'mallet': {
        // over the ground and out at the player
        move(980, b.size < 1.5, 0.62);
        b.size = 1 + 2.1 * ramp(t, 0.18, 1.15) ** 1.6;
        frame = Math.floor(t * 14) % 2 ? 'hang0' : 'hang1';
        this.trail(secs, 0.03, 0.42);
        this.streaks(t, 5);
        for (let i = 0; i < 3; i++) { const a = t * 9 + i * 2.1, r = 30 * b.size; this.star({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r * 0.6, r: 6 * b.size, turn: a, alpha: ramp(t, 0.1, 0.25) }); }
        if (t > 0.5) s.hero.setDepth(33);
        break;
      }
      case 'nails': {
        move(2050, false);
        const down = ramp(t, 0.5, 1);
        // legs going like mad on the way up, head first on the way down
        frame = b.vy < 0 || down < 0.3 ? (Math.floor(t * 22) % 2 ? 'hang0' : 'hang1') : 'glide0';
        b.angle = Math.sin(t * 38) * 0.22 * (1 - down) + down * Math.PI * (face < 0 ? -1 : 1);
        this.trail(secs, 0.045, 0.28);
        if (t < 0.5) for (let i = 0; i < 4; i++) { const a = -0.5 - i * 0.7, r = 26 + t * 60; g.lineStyle(3, 0xffdf9a, 1 - t * 2).lineBetween(this.at.x + Math.cos(a) * r, this.at.y + Math.sin(a) * r, this.at.x + Math.cos(a) * (r + 11), this.at.y + Math.sin(a) * (r + 11)); }
        break;
      }
      case 'board': {
        const free = t > 0.72;
        if (!free) {
          // his coat is caught. It holds, and holds
          const swing = Math.sin(t * 13) * 0.55 * this.grip * (1 - t * 0.75), sag = ramp(t, 0.3, 0.72) ** 2 * 9;
          b.angle = -swing; b.x = this.at.x + Math.sin(swing) * 16; b.y = this.at.y + 2 + sag;
          frame = Math.floor(t * 9) % 2 ? 'hang0' : 'hang1';
          g.lineStyle(2.5, 0x33213d, 1).lineBetween(this.at.x, this.at.y - 17, b.x - Math.sin(swing) * 10, b.y - 12);
        }
        this.once('rip', free, () => { s.host.audio.play('paper'); s.fx.confetti(this.at.x, this.at.y - 14, 9); s.hero.kick(-1.6); Object.assign(b, { vx: this.grip * 70, vy: 40, spin: this.grip * 5 }); });
        if (free) { b.vy += 1700 * secs; b.x += b.vx * secs; b.y += b.vy * secs; b.angle += b.spin * secs; frame = Math.floor(t * 18) % 2 ? 'fall' : 'hang0'; this.trail(secs, 0.045, 0.25); }
        break;
      }
      case 'ball': {
        move(1500, true, 0.2);
        if (b.vy === 0) b.vx *= Math.exp(-secs * 2.4);
        // he nearly gets away with it
        const over = ramp(t, 0.66, 0.98);
        upright = true; face = -dir;
        frame = over > 0 ? 'fall' : Math.floor(t * 9) % 2 ? 'skid' : 'crouch';
        b.angle = over ? dir * (Math.PI / 2) * (over < 1 ? over * over : 1) : Math.sin(t * 17) * 0.2 * ramp(t, 0.05, 0.2);
        this.once('thump', over >= 1, () => { s.fx.land(b.x + dir * 16, b.y + MIDDLE, 0.8); s.host.audio.play('crash'); s.hero.kick(1); });
        const hx = b.x + Math.sin(b.angle) * 34, hy = b.y + MIDDLE - Math.cos(b.angle) * 40;
        for (let i = 0; i < 4; i++) { const a = t * 8 + (i * Math.PI) / 2; this.star({ x: hx + Math.cos(a) * 24, y: hy + Math.sin(a) * 7, r: 5 + Math.sin(a) * 1.4, turn: a, alpha: ramp(t, 0.08, 0.2) }); }
        break;
      }
      case 'roller': {
        // stuck to the glass, round he goes
        const c = s.hazards.clock(this.index);
        if (c) {
          this.grip ||= c.turn;
          const from = Math.max(-0.5, Math.min(0.5, (this.at.y - c.y) / 150)), a = from + (c.turn - this.grip), under = Math.max(0, Math.sin(a));
          b.x = c.x + Math.cos(a) * 134; b.y = c.y + Math.sin(a) * 134; b.angle = a + Math.PI / 2;
          flat = 1 - 0.55 * ramp(t, 0.1, 0.3) * (0.5 + 0.5 * under); b.size = 1.5;
          frame = 'fall';
          this.once('squash', a > 1.2, () => { s.host.audio.play('crash'); s.quake(220, 0.012); s.fx.land(b.x, b.y + 10, 1); s.fx.confetti(b.x, b.y, 14); });
          if (t < 0.7) for (let i = 0; i < 3; i++) this.star({ x: b.x + Math.cos(t * 7 + i * 2.1) * 34, y: b.y + Math.sin(t * 7 + i * 2.1) * 22, r: 6, turn: t * 7, alpha: 0.9 });
        }
        break;
      }
      case 'pendulum': {
        // away between the wheels, smaller and smaller, turning like a hand
        move(260, false);
        const k = ramp(t, 0.35, 1.2); b.size = 1 + 0.35 * ramp(t, 0.05, 0.3) - 1.2 * k; alpha = 1 - ramp(t, 0.95, 1.2);
        b.vx *= Math.exp(-secs * 1.1); b.vy *= Math.exp(-secs * 1.6);
        frame = 'fall'; this.trail(secs, 0.05, 0.22);
        for (let i = 0; i < 3; i++) { const q = t * 1.5 - i * 0.16; if (q > 0 && q < 1) g.lineStyle(3 * (1 - q), 0xe0a83f, 0.7 * (1 - q)).strokeCircle(this.at.x, this.at.y, 12 + q * 150); }
        break;
      }
      case 'word':
        move(1300, true, 0); upright = true;
        if (b.vy === 0) b.vx *= Math.exp(-secs * 6);
        frame = t < 0.35 ? 'crouch' : t < 0.75 ? 'rest' : 'sit';
        s.stifle(0.38 * ramp(t, 0.15, 0.9));
        break;
    }
    const feet = MIDDLE * b.size;
    s.hero.update({ frame, x: b.x, y: b.y + feet, face, scale: b.size, alpha }, Math.max(dt, real * 0.35), t, false);
    const img = s.hero.img, tall = img.scaleY;
    if (flat < 1) img.setScale(img.scaleX * (1.15 + (1 - flat) * 0.5), tall * flat);
    // he turns about his middle, unless he is on his feet
    const back = upright ? { x: b.x, y: b.y + feet } : { x: b.x - Math.sin(b.angle) * feet, y: b.y + Math.cos(b.angle) * feet };
    img.setRotation(b.angle).setPosition(back.x, back.y + 1);
  }

  // no blow at all. He looks for the way, and then there isn't one
  private lose(t: number, real: number): void {
    const { s, body: b } = this, white = s.sim.def.chapter === 4, k = ramp(t, 0.05, 1);
    this.pace = 1;
    this.hole = 78 * (1 - k) ** 1.4;
    const face = t < 0.3 ? this.face : t < 0.62 ? -this.face : this.face;
    s.hero.update({ frame: t > 0.8 ? 'rest' : 'idle', x: b.x, y: b.y + MIDDLE, face, alpha: white ? 1 - ramp(t, 0.6, 1.1) : 1 }, real, t, s.calm);
  }

  // copies of him, left behind
  private trail(secs: number, every: number, alpha: number): void {
    if (!this.pace || (this.ghost += secs) < every) return;
    this.ghost = 0;
    const { img } = this.s.hero, o = this.s.add.image(img.x, img.y, img.texture.key).setOrigin(img.originX, img.originY).setScale(img.scaleX, img.scaleY).setRotation(img.rotation).setAlpha(alpha).setTint(0xffc98a).setDepth(img.depth - 2);
    this.s.world.push(o);
    this.s.tweens.add({ targets: o, alpha: 0, duration: 260 });
  }
  private streaks(t: number, count: number): void {
    const { body: b } = this, speed = Math.hypot(b.vx, b.vy) || 1, fade = Math.min(1, t * 6) * (1 - ramp(t, 0.55, 0.95));
    for (let i = 0; i < count; i++) {
      const side = (i - (count - 1) / 2) * 9 * b.size, back = 26 + ((i * 37) % 23), long = 34 + ((i * 53) % 40), [ux, uy] = [b.vx / speed, b.vy / speed];
      this.g.lineStyle(2.4, 0xfff1d6, 0.65 * fade).lineBetween(b.x - ux * back - uy * side, b.y - uy * back + ux * side, b.x - ux * (back + long) - uy * side, b.y - uy * (back + long) + ux * side);
    }
  }
  private star({ x, y, r, turn, alpha, colour = 0xffdf6e }: Star): void {
    const points = Array.from({ length: 10 }, (_, i) => { const a = turn + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; return { x: x + Math.cos(a) * q, y: y + Math.sin(a) * q }; });
    this.g.fillStyle(colour, alpha).fillPoints(points as Phaser.Math.Vector2[], true);
  }
  // the moment itself
  private burst(t: number, size: number): void {
    const k = t / 0.2, spikes = 11, shape = (r: number, turn: number) => Array.from({ length: spikes * 2 }, (_, i) => { const a = turn + (i * Math.PI) / spikes, q = r * (i % 2 ? 0.52 : 1 + ((i * 7) % 5) * 0.09); return { x: this.at.x + Math.cos(a) * q, y: this.at.y + Math.sin(a) * q }; }) as Phaser.Math.Vector2[];
    const r = (26 + 44 * Math.sqrt(k)) * size, alpha = 1 - k * k;
    this.g.fillStyle(0xcf4b45, alpha).fillPoints(shape(r * 1.18, 0.1), true).fillStyle(0xffdf6e, alpha).fillPoints(shape(r * 0.92, 0.22), true).fillStyle(0xfff7e4, alpha).fillPoints(shape(r * 0.55, 0.05), true);
  }
}
