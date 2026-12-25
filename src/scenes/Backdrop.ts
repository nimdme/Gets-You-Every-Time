import type Phaser from 'phaser';
import { PALETTES } from '../art/palettes.ts';
import type { Oddity } from '../content/oddities.ts';
import { ODD, RES, STRING, WHEEL } from '../art/textures.ts';

const backOut = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

type Piece = [x: number, texture: 'tent.mid' | 'tent.near' | 'tower' | 'stall', size: number];
/** The skyline of each chapter. Pieces are listed from far to near. */
const PLACES: Record<number, { wheel: number; far: Piece[]; near: Piece[]; flaky: boolean; lit?: number }> = {
  1: {
    wheel: 255, flaky: false,
    far: [[90, 'tent.mid', 0.86], [560, 'tent.mid', 0.84], [1090, 'tent.mid', 0.96], [1480, 'tent.mid', 0.8]],
    near: [[320, 'tent.near', 0.6], [760, 'tent.near', 0.98], [1300, 'tent.near', 0.7], [1690, 'tent.near', 0.95]],
  },
  2: {
    wheel: 720, flaky: true,
    far: [[120, 'tower', 0.95], [470, 'tent.mid', 0.8], [980, 'tent.mid', 0.7], [1320, 'tower', 1.05]],
    near: [[330, 'stall', 0.95], [610, 'tent.near', 0.55], [860, 'stall', 1.05], [1130, 'tent.near', 0.7], [1430, 'stall', 0.95], [1700, 'tent.near', 0.8]],
  },
  3: {
    wheel: 480, flaky: true, lit: 0.7,
    far: [[70, 'tent.mid', 0.6], [900, 'tent.mid', 0.62], [1400, 'tower', 0.8]],
    near: [[210, 'stall', 0.7], [1040, 'tent.near', 0.5], [1600, 'stall', 0.7]],
  },
  // Most of it has been taken down.
  4: {
    wheel: 700, flaky: true, lit: 0.22,
    far: [[240, 'tent.mid', 0.55], [1180, 'tower', 0.7]],
    near: [[980, 'stall', 0.6]],
  },
  5: {
    wheel: 690, flaky: false,
    far: [[110, 'tent.mid', 0.9], [500, 'tower', 0.8], [1060, 'tent.mid', 0.9], [1460, 'tent.mid', 0.8]],
    near: [[420, 'tent.near', 0.62], [860, 'stall', 0.9], [1250, 'tent.near', 0.85], [1660, 'stall', 0.9]],
  },
};

/** The carnival behind every room. The intro drives its settings to build it piece by piece. */
export class Backdrop {
  /** 1 is a dark field under stars, 0 is dusk. */
  night = 0;
  /** Moonlight. The moon hangs where the sun will be. */
  moon = 0;
  /** Share of the bulbs that are lit. */
  lights = 1;
  /** How far the poles that carry the lights have risen. */
  poles = 1;
  /** How far the tents have popped up, like a paper book. */
  rise = 1;
  /** How much of the big wheel has come together. */
  wheel = 1;
  spin = 1;
  /** Repeats the skyline for ever, for a very long walk. */
  wrap = false;
  readonly bulbs: { img: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  readonly chapter: number;
  private place: (typeof PLACES)[number];
  private box: Phaser.GameObjects.Container;
  private nightSky: Phaser.GameObjects.Image;
  private moonDisc: Phaser.GameObjects.Image;
  private hills: Phaser.GameObjects.Image;
  private rim: Phaser.GameObjects.Image;
  private stand: Phaser.GameObjects.Image;
  private cabs: Phaser.GameObjects.Image[];
  private pieces: { img: Phaser.GameObjects.Image; x: number; depth: number; order: number; size: number }[];
  private posts: { img: Phaser.GameObjects.Image; x: number }[] = [];
  private strings: { img: Phaser.GameObjects.Image; x: number }[] = [];
  private angle = 0;

  constructor(scene: Phaser.Scene, chapter: number) {
    this.chapter = chapter;
    this.place = PLACES[chapter]!;
    const img = (name: string, ox = 0.5, oy = 0.5) => scene.add.image(0, 0, `ch${chapter}.${name}`).setOrigin(ox, oy).setScale(1 / RES);
    const sky = img('sky', 0, 0);
    this.nightSky = img('night', 0, 0);
    this.moonDisc = scene.add.image(...PALETTES[chapter]!.sunAt, 'moon').setScale(1 / RES);
    this.hills = img('hills', 0, 1);
    this.stand = img('stand', 0.5, 0.016);
    this.rim = img('rim');
    this.cabs = Array.from({ length: 12 }, () => img('cab', 0.5, 0.1));
    const piece = (depth: number) => ([x, texture, size]: Piece, i: number) => ({ img: img(texture, 0.5, 1), x, size, depth, order: i * 2 + (depth > 0.2 ? 1 : 0) });
    const far = this.place.far.map(piece(0.14)), near = this.place.near.map(piece(0.24));
    this.pieces = [...far, ...near];
    const parts: Phaser.GameObjects.GameObject[] = [sky, this.nightSky, this.moonDisc, this.stand, this.rim, ...this.cabs, this.hills, ...far.map((t) => t.img)];
    // Poles and lights stand between the far pieces and the near ones.
    for (let i = 0; i < 8; i++) {
      const post = img('pole', 0.5, 0.042);
      this.posts.push({ img: post, x: i * STRING.w - 40 });
      parts.push(post);
    }
    for (let i = 0; i < 7; i++) {
      const s = img('string', 0, 0);
      this.strings.push({ img: s, x: i * STRING.w - 40 });
      parts.push(s);
      for (let k = 1; k < 8; k++) {
        const t = k / 8, b = img('bulb');
        this.bulbs.push({ img: b, x: i * STRING.w - 40 + STRING.w * t, y: 118 + STRING.sag * 4 * t * (1 - t) + 6 });
        parts.push(b);
      }
    }
    parts.push(...near.map((t) => t.img));
    this.box = scene.add.container(0, 0, parts).setDepth(-30);
  }
  private odd: Oddity = {};
  /** Takes things away and puts others in the wrong place. Call with nothing to put it all right. */
  lose(odd: Oddity = {}): void {
    this.odd = odd;
    const ch = `ch${this.chapter}`, order = [7, 2, 10, 4, 0, 8, 5, 11, 1, 9, 3, 6].slice(0, odd.cabs ?? 0);
    this.cabs.forEach((c, i) => {
      const item = odd.cabins?.[i];
      c.setTexture(item ? `${ch}.odd.${item}` : `${ch}.cab`).setOrigin(0.5, item ? 0.3 : 0.1).setScale((item ? 0.5 : 1) / RES).setVisible(!!item || !order.includes(i));
    });
    this.pieces.forEach((t, i) => t.img.setVisible(!odd.gone?.includes(i)).setFlipY(!!odd.upside?.includes(i)));
    this.strings.forEach((s, i) => s.img.setVisible(!odd.strings?.includes(i)));
    this.bulbs.forEach((b, i) => {
      const item = odd.bulbs?.[i];
      b.img.setTexture(item ? `${ch}.odd.${item}` : `${ch}.bulb`).setOrigin(0.5, item ? (item === 'sock' ? 50 : item === 'specs' ? 76 : 70) / ODD.h : 0.5).setVisible(!odd.strings?.includes(Math.floor(i / 7)));
    });
  }
  /** For a slow change from one chapter's skyline to the next. */
  fade(alpha: number, depth = -30): void { this.box.setAlpha(alpha).setDepth(depth); }
  /** The share of bulbs that still work in this chapter. */
  get full(): number { return this.place.lit ?? 1; }
  destroy(): void { this.box.destroy(true); }
  /** The finished carnival, `dark` from dusk (0) to night (1). */
  settle(dark = 0): void { Object.assign(this, { night: dark, moon: 0, lights: this.full, poles: 1, rise: 1, wheel: 1, spin: 1 }); }

  update(time: number, secs: number, viewX: number, viewY: number, spare: number, calm: boolean, boxX = viewX): void {
    // Slightly larger than the view, so a camera shake never shows its edge.
    this.box.setPosition(boxX - 16, viewY - 9).setScale(1 + 32 / 960);
    const down = (spare - viewY) * 0.22;
    this.nightSky.setAlpha(this.night);
    this.moonDisc.setAlpha(this.moon).setScale((0.94 + this.moon * 0.06) / RES);
    if (!calm) this.angle += secs * 0.11 * this.spin * (this.odd.backwards ? -1 : 1);
    // Scenery stays a dark shape until the light finds it.
    const shade = Math.round(255 * (1 - this.night * 0.62)), tint = (shade << 16) | (shade << 8) | Math.min(255, shade + 24);

    // The wheel: the stand rises, the rim turns into place, and the cabs fly in to join it.
    const stand = backOut(clamp(this.wheel * 3)), rim = backOut(clamp(this.wheel * 2.4 - 0.55));
    const loop = (x: number, span: number, lead: number) => (this.wrap ? (((x + lead) % span) + span) % span - lead : x);
    const wx = loop(this.place.wheel - viewX * 0.05, 1500, 260), wy = 235 + down * 0.6;
    this.stand.setPosition(wx, wy + (1 - stand) * 340).setTint(tint);
    this.rim.setPosition(wx, wy).setRotation(this.angle - (1 - rim) * 2.4).setScale(Math.max(0.001, rim) / RES).setAlpha(clamp(rim * 3)).setTint(tint);
    this.cabs.forEach((c, i) => {
      const home = clamp(this.wheel * 3.4 - 1.5 - i * 0.075), k = 1 - (1 - home) ** 3;
      const a = this.angle + (i * Math.PI) / 6 - (1 - k) * 2.6, r = WHEEL.r + (1 - k) * 330;
      c.setPosition(wx + Math.cos(a) * r, wy + Math.sin(a) * r).setAlpha(clamp(home * 4)).setRotation(calm ? 0 : Math.sin(time * 1.4 + i) * 0.1 + (1 - k) * 3).setTint(tint);
    });
    this.hills.setPosition(-40 - (this.wrap ? 0 : viewX * 0.07), 545 + down * 0.7).setTint(tint);
    for (const t of this.pieces) {
      // Paper unfolding: wide and flat, then tall, with a small sway as it settles.
      const open = clamp(this.rise * 3 - t.order * 0.22), up = backOut(open);
      t.img.setPosition(loop(t.x - 30 - viewX * t.depth, 1900, 320), 542 + down)
        .setScale((t.size * (1 + (1 - open) * 0.35)) / RES, Math.max(0.001, (t.size * up) / RES))
        .setRotation(open > 0 && open < 1 ? Math.sin(open * 9) * 0.05 * (1 - open) : 0).setTint(tint);
    }
    const sx = -viewX * 0.18;
    for (const p of this.posts) p.img.setPosition(loop(p.x + sx, STRING.w * 7, STRING.w), 116 + down * 0.5 + (1 - this.poles) * 480).setTint(tint);
    for (const s of this.strings) s.img.setPosition(loop(s.x + sx, STRING.w * 7, STRING.w), 116 + down * 0.5).setAlpha(clamp(this.poles * 5 - 4)).setTint(tint);
    const lit = this.lights * this.bulbs.length;
    this.bulbs.forEach((b, i) => {
      const on = clamp(lit - i);
      const sway = calm ? 0 : Math.sin(time * 1.1 + b.x * 0.02) * 1.6;
      // In later chapters a few bulbs are tired.
      const tired = this.place.flaky && i % 6 === 2 ? (calm ? 0.35 : Math.sin(time * 1.3 + i) + Math.sin(time * 9 + i * 3) * 0.4 > 0 ? 0.9 : 0.12) : 1;
      b.img.setPosition(loop(b.x + sx, STRING.w * 7, STRING.w) + sway, b.y + down * 0.5)
        .setAlpha(on * tired * (calm ? 1 : 0.82 + 0.18 * Math.sin(time * 2.3 + i * 1.7)))
        .setScale((1 + (on < 1 ? on : 0) * 0.9) / RES);
      // Something hung there by mistake does not shine.
      if (this.odd.bulbs?.[i]) b.img.setAlpha(clamp(this.poles * 5 - 4)).setScale(0.62 / RES).setTint(tint).setRotation(calm ? 0 : Math.sin(time * 1.2 + i) * 0.12);
    });
  }
}
