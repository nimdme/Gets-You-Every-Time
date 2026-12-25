import type Phaser from 'phaser';
import { TILE } from '../core/room.ts';
import type { Item } from '../content/oddities.ts';
import { CUSTOM } from './custom.ts';
import { PALETTES, type Palette } from './palettes.ts';

/**
 * Draws every texture in code. The game only ever asks for these names, so
 * commissioned images can replace them one at a time: put a file with the same
 * name in art/custom/ (see art/README.md).
 */
export const LITE = import.meta.env.DEV && new URLSearchParams(location.search).has('lite');
/** A small phone would run out of memory, or stutter. Only some browsers say how much there is. */
function weak(): boolean { return typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4; }
/** Drawn at double size to stay sharp. `?lite` (development only) keeps browser tests fast. */
export const RES = LITE || weak() ? 1 : 2;
type Add = (key: string, w: number, h: number, draw: Draw, res?: number) => void;
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Fixed pseudo-random numbers, so scenery is the same on every visit. */
export function seeded(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

/** Shape of one drawing of the player. Angles are in radians, lengths in pixels. */
interface Pose { legs?: [number, number]; lift?: [number, number]; lean?: number; arm?: number; flare?: number; sink?: number; hand?: 'back' | 'up' | 'belly' | 'eye'; sit?: boolean; /** Turns the head: below 0 is back. */ nod?: number; /** Lifts the shoulders. */ shrug?: number }
export const RUN_FRAMES = 12;
const POSES: Record<string, Pose> = {
  // The laugh in the ending: he looks at the step, and then it gets him. Only his shoulders, head and hands move.
  look: { lean: 2.5, nod: 0.5 },
  laugh0: { lean: -0.5, nod: -0.42, hand: 'belly' },
  laugh1: { lean: 0.5, nod: -0.3, shrug: 2.2, hand: 'belly' },
  chuckle0: { lean: 3, nod: 0.3, hand: 'belly' },
  chuckle1: { lean: 3, nod: 0.24, shrug: 1.8, hand: 'belly' },
  wipe: { lean: 1.5, nod: 0.16, hand: 'eye' },
  idle: {}, rest: { lean: 3, sink: 1.5, hand: 'back' }, sit: { sit: true, lean: 1, sink: 9 },
  jump: { legs: [-5, 4], lift: [2, 7], lean: 2, arm: 0.9, flare: -2 }, fall: { legs: [-4, 5], lift: [4, 2], arm: 1.9, flare: 4 },
  crouch: { legs: [-4, 4], lean: 3, sink: 6, flare: 5, arm: 0.6 }, skid: { legs: [5, 9], lean: -4, arm: 1.2, flare: 1 },
  glide0: { legs: [-4, -1], lift: [5, 3], arm: 2, flare: 15 }, glide1: { legs: [-3, 1], lift: [3, 5], arm: 2.1, flare: 13 },
  hang: { legs: [-3, 0], lift: [1, 3], hand: 'up', flare: 2 },
};
for (let i = 0; i < RUN_FRAMES; i++) {
  const a = (i / RUN_FRAMES) * Math.PI * 2;
  POSES[`run${i}`] = {
    legs: [Math.cos(a) * 8, -Math.cos(a) * 8], lift: [Math.max(0, Math.sin(a)) * 6, Math.max(0, -Math.sin(a)) * 6],
    lean: 3.5, sink: Math.cos(a * 2) * 1.2, arm: Math.cos(a) * 0.75, flare: 1 + Math.sin(a * 2) * 1.5,
  };
}
export const PLAYER_ART = { w: 64, h: 62, foot: 58, neck: 28 };

/** Lets go of the scenery of every chapter but these. Nothing may still be showing it. It is drawn again if it is needed. */
export function dropTextures(scene: Phaser.Scene, keep: number[]): void {
  for (const key of scene.textures.getTextureKeys()) {
    const chapter = /^ch(\d)\./.exec(key)?.[1];
    if (chapter && !keep.includes(Number(chapter))) scene.textures.remove(key);
  }
}

export function makeTextures(scene: Phaser.Scene, chapter: number): void {
  const p = PALETTES[chapter]!;
  const add = (key: string, w: number, h: number, draw: Draw, res = RES) => {
    if (scene.textures.exists(key)) return; // Shared pieces keep the colours of the first chapter that needs them.
    const t = scene.textures.createCanvas(key, w * res, h * res)!;
    const c = t.getContext();
    c.scale(res, res);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const custom = CUSTOM.get(key);
    if (custom) c.drawImage(custom, 0, 0, w, h); else draw(c, w, h);
    t.refresh();
  };
  const at = (name: string) => `ch${chapter}.${name}`;

  add(at('sky'), 960, 540, (c, w, h) => sky(c, w, h, p));
  add('paper', 256, 256, (c, w, h) => {
    const r = seeded(7);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(255,240,220,.05)' : 'rgba(30,10,40,.06)';
      c.fillRect(r() * w, r() * h, 1 + r() * 2.5, 0.8);
    }
  });

  // Ground. Trick floors use exactly the same textures as honest ones.
  add(at('fill'), TILE + 1, TILE + 1, (c, w, h) => { c.fillStyle = p.ground; c.fillRect(0, 0, w, h); });
  for (const [name, colour] of [['top0', p.trimA], ['top1', p.trimB]] as const) {
    add(at(name), TILE + 1, TILE + 1, (c, w, h) => {
      c.fillStyle = p.ground; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.roundRect(0, 0, w, 15, [0, 0, 12, 12]); c.fill();
      c.fillStyle = colour; c.beginPath(); c.roundRect(0, 0, w, 12, [0, 0, 11, 11]); c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, w, 2);
    });
  }
  add('spring', 90, 14, (c, w) => {
    c.strokeStyle = p.light; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i <= 12; i++) c.lineTo(8 + (i * (w - 16)) / 12, i % 2 ? 4 : 12);
    c.stroke();
  });
  add('glove', 90, 34, (c) => {
    c.strokeStyle = p.trimA; c.lineWidth = 3; c.beginPath();
    for (let i = 0; i <= 8; i++) c.lineTo(36 + i * 7, i % 2 ? 8 : 26);
    c.stroke();
    c.fillStyle = p.balloon; c.beginPath(); c.roundRect(2, 3, 30, 28, 13); c.fill();
    c.beginPath(); c.ellipse(20, 6, 9, 6, -0.3, 0, 7); c.fill();
    c.fillStyle = p.trimA; c.fillRect(30, 7, 7, 20);
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.5; c.beginPath(); c.arc(17, 12, 9, 0.4, 2.2); c.stroke();
  });
  add('balloon', 40, 92, (c) => {
    c.strokeStyle = 'rgba(255,240,215,.85)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(20, 42); c.bezierCurveTo(27, 56, 12, 68, 21, 88); c.stroke();
    c.fillStyle = p.balloon; c.beginPath(); c.ellipse(20, 21, 15, 18.5, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(20, 38); c.lineTo(15.5, 44); c.lineTo(24.5, 44); c.fill();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(14, 14, 3.4, 6, 0.5, 0, 7); c.fill();
  });
  add('glow', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,225,160,.55)'); g.addColorStop(1, 'rgba(255,225,160,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  add('scrap', 8, 6, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 8, 6); });
  for (const [name, pose] of Object.entries(POSES)) add(`player.${name}`, PLAYER_ART.w, PLAYER_ART.h, (c) => figure(c, pose, p));
  scenery(add, at, p);
  strays(add, (n) => at(`odd.${n}`), p.ground, p.trimA, p.trimB);
  strays(add, (n) => `home.${n}`, '#33253a', '#efe4d0', '#a65a55');
  people(add);
  drawings(add, p);
}

function sky(c: CanvasRenderingContext2D, w: number, h: number, p: Palette) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.22; c.fillStyle = p.sun;
  for (const r of [150, 108, 70]) { c.beginPath(); c.arc(p.sunAt[0], p.sunAt[1], r, 0, 7); c.fill(); }
  c.globalAlpha = 0.12; c.fillStyle = p.sun;
  for (const [x, y, s] of [[160, 110, 1], [430, 70, 0.7], [820, 140, 1.15]] as const) {
    c.beginPath(); c.roundRect(x, y, 170 * s, 13, 7); c.roundRect(x + 34, y - 10, 96 * s, 13, 7); c.fill();
  }
}

export const WHEEL = { r: 145, size: 320 };
export const STRING = { w: 260, sag: 36 };
export const TENTS = { mid: { w: 260, h: 240 }, near: { w: 340, h: 290 } };

/** How much crayon may still be used. The intro raises this to let the drawing draw itself. */
const ink = { left: Infinity };
export const PAPER = { w: 150, h: 116, res: 5 };
/** Crayon needed for the whole first drawing. */
const FULL = 1150;
let drawUs: (c: CanvasRenderingContext2D, balloon: boolean) => void = () => {};
/** Redraws the live copy of the first drawing with only `amount` (0 to 1) of its lines. */
export function sketch(scene: Phaser.Scene, amount: number): void {
  const t = scene.textures.get('drawing.live') as Phaser.Textures.CanvasTexture, c = t.getContext();
  c.clearRect(0, 0, PAPER.w, PAPER.h);
  const custom = CUSTOM.get('drawing.us');
  if (custom) {
    // Somebody else's drawing cannot be drawn line by line, so it appears from left to right.
    c.save(); c.beginPath(); c.rect(0, 0, PAPER.w * amount, PAPER.h); c.clip();
    c.drawImage(custom, 0, 0, PAPER.w, PAPER.h); c.restore(); t.refresh();
    return;
  }
  ink.left = amount >= 1 ? Infinity : amount * FULL;
  drawUs(c, true);
  ink.left = Infinity;
  t.refresh();
}

/** Wren's crayon drawings. The first hangs beside the chair in the intro, and again in the ending. */
function drawings(add: Add, p: Palette) {
  const INK = '#3b2a4a', RED = '#d8322f', BLUE = '#3d6ea8', GOLD = '#e8a21c', GREEN = '#5f8f4a';
  const page = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = 'rgba(20,10,30,.35)'; c.fillRect(3, 4, w - 4, h - 4);
    c.fillStyle = '#fdf3dc'; c.fillRect(1, 1, w - 4, h - 4);
    c.fillStyle = '#cf4b45'; c.beginPath(); c.arc(w / 2 - 1, 5, 3, 0, 7); c.fill();
  };
  let r = seeded(23);
  /** A waxy line that wobbles and doubles, as a child would draw it. */
  const crayon = (c: CanvasRenderingContext2D, colour: string, size: number, ...points: [number, number][]) => {
    c.strokeStyle = colour; c.lineWidth = size;
    const had = ink.left;
    for (let pass = 0; pass < 2; pass++) {
      ink.left = had;
      c.globalAlpha = pass ? 0.45 : 0.9; c.beginPath();
      let last: [number, number] | null = null;
      for (const [x, y] of points) {
        const jx = (r() - 0.5) * 1.6, jy = (r() - 0.5) * 1.6;
        if (ink.left <= 0) continue;
        const d = last ? Math.hypot(x - last[0], y - last[1]) : 0, k = d > ink.left ? ink.left / d : 1;
        const nx = last ? last[0] + (x - last[0]) * k : x, ny = last ? last[1] + (y - last[1]) * k : y;
        c.lineTo(nx + jx * k, ny + jy * k);
        ink.left -= d;
        last = [x, y];
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  const round = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, rx: number, ry = rx) =>
    crayon(c, colour, 1.8, ...Array.from({ length: 13 }, (_, i): [number, number] => [x + Math.cos(i / 1.9) * rx, y + Math.sin(i / 1.9) * ry]));
  const person = (c: CanvasRenderingContext2D, x: number, base: number, size: number, coat: string, arms: [number, number][]) => {
    const top = base - size;
    crayon(c, INK, 2, [x - size * 0.08, base - size * 0.25], [x - size * 0.1, base]); crayon(c, INK, 2, [x + size * 0.08, base - size * 0.25], [x + size * 0.1, base]);
    if (ink.left > 0) { c.fillStyle = coat; c.globalAlpha = 0.45; c.beginPath(); c.moveTo(x, top + size * 0.3); c.lineTo(x + size * 0.24, base - size * 0.2); c.lineTo(x - size * 0.24, base - size * 0.2); c.fill(); c.globalAlpha = 1; }
    crayon(c, coat, 2.2, [x, top + size * 0.3], [x + size * 0.24, base - size * 0.2], [x - size * 0.24, base - size * 0.2], [x, top + size * 0.3]);
    for (const [ax, ay] of arms) crayon(c, coat, 2, [x, top + size * 0.42], [ax, ay]);
    round(c, INK, x, top + size * 0.17, size * 0.14);
    if (ink.left > 0) { c.fillStyle = INK; c.fillRect(x - size * 0.06, top + size * 0.14, 1.6, 1.6); c.fillRect(x + size * 0.05, top + size * 0.14, 1.6, 1.6); }
    crayon(c, INK, 1.3, [x - size * 0.06, top + size * 0.21], [x, top + size * 0.24], [x + size * 0.06, top + size * 0.21]);
  };
  const words = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour = INK) => {
    c.fillStyle = colour; c.font = `${size}px "Gochi Hand", cursive`; c.textAlign = 'left';
    const whole = c.measureText(text).width;
    c.fillText(text.slice(0, Math.max(0, Math.ceil(ink.left / 16))), x - whole / 2, y);
    ink.left -= text.length * 16;
  };
  drawUs = (c, balloon) => {
    r = seeded(23);
    page(c, PAPER.w, PAPER.h);
    crayon(c, GREEN, 3, [8, 86], [60, 84], [140, 87]);
    crayon(c, GOLD, 2.2, [18, 16], [24, 24]); round(c, GOLD, 20, 20, 8);
    person(c, 56, 85, 58, INK, [[78, 62], [36, 58]]);
    crayon(c, GOLD, 2, [32, 58], [40, 58], [40, 69], [32, 69], [32, 58]); crayon(c, GOLD, 1.4, [36, 61], [36, 67]);
    person(c, 97, 85, 35, RED, [[78, 62], [112, 62]]);
    // Without its balloon, the string has nothing to hold it up.
    if (balloon) {
      crayon(c, INK, 1.1, [112, 62], [116, 48], [114, 36]);
      const grown = Math.max(0, Math.min(1, ink.left / 180));
      c.fillStyle = RED; c.beginPath(); c.ellipse(114, 26, 8 * grown, 10 * grown, 0, 0, 7); c.fill();
      ink.left -= 180;
    }
    words(c, 'me and Grandpa', 74, 100, 15); words(c, 'by Wren', 122, 111, 10, BLUE);
  };
  add('drawing.us', PAPER.w, PAPER.h, (c) => drawUs(c, true), PAPER.res);
  add('drawing.empty', PAPER.w, PAPER.h, (c) => drawUs(c, false), PAPER.res);
  add('drawing.live', PAPER.w, PAPER.h, (c) => page(c, PAPER.w, PAPER.h), PAPER.res);
  add('drawing.fish', 150, 116, (c, w, h) => {
    page(c, w, h);
    round(c, BLUE, 74, 56, 38, 30); crayon(c, BLUE, 2, [44, 40], [104, 40]);
    c.fillStyle = GOLD; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(72, 60, 15, 9, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    round(c, GOLD, 72, 60, 15, 9); crayon(c, GOLD, 2.2, [86, 60], [97, 52], [97, 68], [86, 60]);
    c.fillStyle = INK; c.fillRect(63, 57, 2.4, 2.4);
    crayon(c, INK, 2, [62, 49], [82, 49]); crayon(c, INK, 2, [66, 49], [68, 43], [77, 43], [79, 49]);
    crayon(c, '#b5813f', 2.4, [110, 34], [124, 32], [126, 46], [112, 48], [110, 34]);
    words(c, 'the Admiral', 74, 19, 14); words(c, 'he only likes toast', 78, 105, 11, BLUE);
  });
  add('drawing.hat', 150, 116, (c, w, h) => {
    page(c, w, h);
    crayon(c, GREEN, 3, [8, 88], [70, 86], [140, 88]);
    person(c, 72, 87, 60, INK, [[50, 58], [94, 58]]);
    // The wrong hat: tall and blue, not flat and red.
    c.fillStyle = BLUE; c.globalAlpha = 0.6; c.fillRect(62, 8, 20, 20); c.globalAlpha = 1;
    crayon(c, BLUE, 2.4, [54, 29], [90, 29]); crayon(c, BLUE, 2.2, [62, 28], [62, 8], [82, 8], [82, 28]);
    words(c, 'Grandpas red hat', 74, 104, 13); crayon(c, INK, 2, [76, 101], [94, 99]); crayon(c, INK, 1.6, [76, 98], [94, 103]);
    words(c, '?', 122, 62, 26, RED);
  });
  add('drawing.build', 150, 116, (c, w, h) => {
    page(c, w, h);
    crayon(c, '#a5673a', 3, [10, 80], [62, 80]); crayon(c, '#a5673a', 3, [92, 80], [140, 80]); crayon(c, '#a5673a', 3, [64, 84], [88, 94]);
    person(c, 42, 79, 54, INK, [[62, 40], [28, 58]]);
    crayon(c, INK, 2.6, [62, 40], [66, 28]); crayon(c, '#777', 4, [60, 27], [73, 30]);
    person(c, 112, 79, 33, RED, [[98, 58], [124, 58]]);
    for (const x of [92, 96, 100]) crayon(c, '#777', 1.4, [x, 52], [x, 58]);
    words(c, 'the floor that falls', 74, 18, 14); words(c, 'I am the nails', 104, 106, 11, BLUE);
  });
  add('drawing.wheel', 150, 116, (c, w, h) => {
    page(c, w, h);
    round(c, BLUE, 74, 58, 36);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; crayon(c, BLUE, 1.3, [74 - Math.cos(a) * 36, 58 - Math.sin(a) * 36], [74 + Math.cos(a) * 36, 58 + Math.sin(a) * 36]); }
    crayon(c, RED, 2.4, [54, 28], [94, 28], [89, 40], [59, 40], [54, 28]);
    person(c, 67, 38, 27, INK, [[58, 18], [78, 26]]); person(c, 84, 38, 18, RED, [[78, 26], [94, 18]]);
    words(c, "Grandpa says don't look down", 73, 100, 10.5); words(c, '(he looked)', 114, 110, 10, BLUE);
  });
  add('drawing.torn', 150, 116, (c, w, h) => {
    // Torn down the middle and pinned back up, not quite straight.
    c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(72, 0); for (let i = 1; i <= 12; i++) c.lineTo(72 + (i % 2 ? 6 : -4), (i * h) / 12); c.lineTo(0, h); c.clip();
    page(c, w, h); crayon(c, GREEN, 3, [8, 86], [142, 86]); person(c, 42, 85, 58, INK, [[64, 62], [22, 60]]); words(c, 'me and Grandpa', 74, 104, 15); c.restore();
    c.save(); c.translate(7, 6); c.rotate(0.06); c.beginPath(); c.moveTo(w, 0); c.lineTo(75, 0); for (let i = 1; i <= 12; i++) c.lineTo(75 + (i % 2 ? 6 : -4), (i * h) / 12); c.lineTo(w, h); c.clip();
    page(c, w - 8, h - 8); crayon(c, GREEN, 3, [8, 86], [138, 86]); person(c, 110, 85, 35, RED, [[90, 66], [124, 64]]); words(c, 'me and Grandpa', 74, 104, 15); c.restore();
  });
  add('drawing.outline', 150, 116, (c, w, h) => {
    page(c, w, h);
    crayon(c, GREEN, 3, [8, 86], [60, 84], [140, 87]);
    // Rubbed out, but the shape has stayed.
    c.globalAlpha = 0.22; c.strokeStyle = INK; c.lineWidth = 1.2; c.setLineDash([3, 3]);
    c.beginPath(); c.arc(56, 37, 8, 0, 7); c.moveTo(56, 45); c.lineTo(70, 73); c.lineTo(42, 73); c.lineTo(56, 45); c.moveTo(51, 73); c.lineTo(50, 85); c.moveTo(61, 73); c.lineTo(62, 85); c.stroke();
    c.setLineDash([]); c.globalAlpha = 0.1; c.fillStyle = '#8a7a6a'; c.beginPath(); c.ellipse(56, 58, 24, 30, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    person(c, 97, 85, 35, RED, [[78, 62], [112, 62]]);
    words(c, 'me and', 74, 104, 15);
  });
  add('drawing.new', 150, 116, (c, w, h) => {
    // The same picture in a steady, grown-up hand. This time the tall one is holding the lantern.
    page(c, w, h);
    const line = (colour: string, size: number, path: () => void) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); path(); c.stroke(); };
    line(GREEN, 1.6, () => { c.moveTo(14, 86); c.quadraticCurveTo(74, 82, 136, 86); });
    const body = (x: number, top: number, wide: number, colour: string) => {
      c.fillStyle = colour; c.globalAlpha = 0.3; c.beginPath(); c.moveTo(x - 4, top); c.lineTo(x + 4, top); c.lineTo(x + wide, 77); c.lineTo(x - wide, 77); c.closePath(); c.fill(); c.globalAlpha = 1; c.strokeStyle = colour; c.lineWidth = 1.4; c.stroke();
      line(INK, 1.4, () => { c.moveTo(x - 4, 77); c.lineTo(x - 4, 85); c.moveTo(x + 4, 77); c.lineTo(x + 4, 85); c.moveTo(x + 5.5, top - 7); c.arc(x, top - 7, 5.5, 0, 7); });
    };
    body(60, 40, 10, '#a63a45'); body(90, 46, 13, INK);
    line(INK, 1.4, () => { c.moveTo(64, 48); c.lineTo(74, 62); c.lineTo(85, 54); c.moveTo(56, 48); c.lineTo(42, 58); });
    c.fillStyle = GOLD; c.fillRect(38, 58, 8, 11); c.fillStyle = RED; c.beginPath(); c.ellipse(90, 34, 8, 3, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(118, 26, 7, 9, 0, 0, 7); c.fill(); line(INK, 0.9, () => { c.moveTo(118, 35); c.quadraticCurveTo(114, 46, 96, 56); });
    c.fillStyle = INK; c.font = 'italic 500 13px Alegreya, serif'; c.textAlign = 'center'; c.fillText('us, still', 74, 103);
  });
  for (const [id, named] of [['drawing.poster', true], ['drawing.nameless', false]] as const) add(id, 130, 160, (c, w, h) => {
    c.fillStyle = 'rgba(20,10,30,.35)'; c.fillRect(3, 4, w - 4, h - 4);
    c.fillStyle = p.trimB; c.fillRect(1, 1, w - 4, h - 4); c.fillStyle = p.trimA; c.fillRect(6, 6, w - 14, h - 14);
    c.fillStyle = p.ground; c.textAlign = 'center';
    c.font = '19px Rye, serif'; if (named) c.fillText("TOMAS'S", 64, 31); c.font = '16px Rye, serif'; c.fillText('FUNHOUSE', 64, 50);
    c.fillStyle = p.trimB; c.beginPath(); c.ellipse(64, 78, 13, 16, 0, 0, 7); c.fill();
    c.strokeStyle = p.ground; c.lineWidth = 1.2; c.beginPath(); c.moveTo(64, 94); c.quadraticCurveTo(70, 102, 64, 110); c.stroke();
    c.fillStyle = p.ground; c.font = 'italic 500 13px Alegreya, serif'; c.fillText(named ? 'Built for Wren,' : 'Built for', 64, 125); c.fillText('who laughs at everything', 64, 140, 108);
  });
}

export const ODD = { w: 80, h: 100 };
/** Things from a quiet room, standing where they do not belong. Each stands on the bottom edge, in the middle. */
function strays(add: Add, name: (item: Item) => string, dark: string, pale: string, warm: string) {
  const draw = (item: Item, path: (c: CanvasRenderingContext2D) => void) => add(name(item), ODD.w, ODD.h, (c) => { c.strokeStyle = dark; c.fillStyle = dark; path(c); });
  const box = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number, r = 2) => { c.fillStyle = colour; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const line = (c: CanvasRenderingContext2D, colour: string, size: number, ...p: number[]) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.stroke(); };
  draw('cup', (c) => { c.strokeStyle = pale; c.lineWidth = 4; c.beginPath(); c.arc(54, 84, 7, -1.4, 1.4); c.stroke(); box(c, pale, 27, 73, 28, 24, 6); box(c, warm, 27, 80, 28, 4, 0); });
  draw('kettle', (c) => { line(c, dark, 7, 54, 78, 69, 64); box(c, dark, 20, 58, 38, 40, 14); c.strokeStyle = dark; c.lineWidth = 5; c.beginPath(); c.arc(39, 58, 15, Math.PI, 0); c.stroke(); box(c, warm, 35, 51, 8, 8, 4); box(c, pale, 26, 66, 4, 20, 2); });
  draw('toaster', (c) => {
    box(c, '#c08a4e', 25, 56, 13, 16, 3); box(c, '#c08a4e', 42, 58, 13, 14, 3);
    box(c, pale, 14, 66, 52, 32, 9); box(c, dark, 20, 66, 40, 3, 1); box(c, dark, 62, 76, 8, 5, 2);
    // A watch, by its chain.
    c.strokeStyle = '#e0a83a'; c.lineWidth = 1.8; c.setLineDash([2.5, 2]); c.beginPath(); c.moveTo(33, 60); c.quadraticCurveTo(20, 58, 21, 80); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#e0a83a'; c.beginPath(); c.arc(21, 86, 6.5, 0, 7); c.fill(); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(21, 86, 4.6, 0, 7); c.fill(); line(c, '#33213d', 1.2, 21, 86, 21, 83, 21, 86, 23.6, 87);
  });
  draw('slippers', (c) => { for (const x of [8, 42]) { box(c, dark, x, 94, 31, 4, 2); c.fillStyle = warm; c.beginPath(); c.moveTo(x + 9, 95); c.quadraticCurveTo(x + 12, 80, x + 22, 82); c.quadraticCurveTo(x + 32, 86, x + 31, 95); c.fill(); c.fillStyle = pale; c.beginPath(); c.arc(x + 14, 84, 4, 0, 7); c.fill(); } });
  draw('phone', (c) => { c.fillStyle = warm; c.beginPath(); c.moveTo(24, 74); c.lineTo(56, 74); c.lineTo(66, 98); c.lineTo(14, 98); c.fill(); c.fillStyle = pale; c.beginPath(); c.arc(40, 86, 8, 0, 7); c.fill(); c.fillStyle = dark; c.beginPath(); c.arc(40, 86, 3, 0, 7); c.fill(); line(c, dark, 7, 16, 72, 20, 65, 60, 65, 64, 72); });
  draw('clock', (c) => {
    // The hands are going the wrong way about it: twenty-five past thirteen.
    c.fillStyle = dark; c.beginPath(); c.arc(40, 66, 31, 0, 7); c.fill(); c.fillStyle = pale; c.beginPath(); c.arc(40, 66, 26, 0, 7); c.fill();
    for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; line(c, dark, 2, 40 + Math.sin(a) * 23, 66 - Math.cos(a) * 23, 40 + Math.sin(a) * 19, 66 - Math.cos(a) * 19); }
    line(c, dark, 3.4, 40, 66, 47, 54); line(c, dark, 2.4, 40, 66, 50, 82);
  });
  draw('chair', (c) => { box(c, dark, 14, 32, 40, 56, 13); box(c, warm, 19, 37, 30, 34, 9); box(c, dark, 10, 64, 56, 24, 8); box(c, warm, 22, 63, 40, 7, 3); box(c, dark, 14, 86, 5, 12, 0); box(c, dark, 57, 86, 5, 12, 0); });
  draw('bedlamp', (c) => { box(c, dark, 28, 93, 24, 5, 2); box(c, dark, 38, 64, 4, 30, 0); c.fillStyle = pale; c.beginPath(); c.moveTo(30, 40); c.lineTo(50, 40); c.lineTo(60, 66); c.lineTo(20, 66); c.fill(); box(c, warm, 20, 62, 40, 4, 0); });
  draw('specs', (c) => { c.strokeStyle = pale; c.lineWidth = 3; for (const x of [27, 53]) { c.beginPath(); c.arc(x, 88, 9, 0, 7); c.stroke(); } line(c, pale, 3, 36, 87, 44, 87); line(c, pale, 2.5, 18, 86, 11, 78); line(c, pale, 2.5, 62, 86, 69, 78); });
  draw('stick', (c) => { c.strokeStyle = dark; c.lineWidth = 5; c.beginPath(); c.moveTo(44, 98); c.lineTo(37, 34); c.quadraticCurveTo(35, 20, 24, 22); c.quadraticCurveTo(17, 24, 19, 33); c.stroke(); box(c, pale, 41, 93, 6, 5, 1); });
  draw('umbrella', (c) => { line(c, dark, 3, 40, 98, 40, 22); c.fillStyle = warm; c.beginPath(); c.moveTo(40, 24); c.quadraticCurveTo(54, 50, 45, 84); c.lineTo(35, 84); c.quadraticCurveTo(26, 50, 40, 24); c.fill(); line(c, pale, 1.5, 40, 28, 37, 82); c.strokeStyle = dark; c.lineWidth = 4; c.beginPath(); c.arc(34, 20, 6, Math.PI, 0); c.stroke(); });
  draw('pills', (c) => { box(c, pale, 6, 82, 68, 16, 3); for (let i = 0; i < 7; i++) { box(c, i === 2 ? dark : warm, 9 + i * 9.1, 85, 7.4, 10, 1.5); } });
  draw('sock', (c) => { box(c, dark, 36, 50, 5, 8, 1); c.fillStyle = pale; c.beginPath(); c.moveTo(30, 54); c.lineTo(47, 54); c.lineTo(47, 80); c.quadraticCurveTo(58, 86, 62, 92); c.quadraticCurveTo(60, 99, 48, 97); c.quadraticCurveTo(30, 92, 30, 80); c.fill(); box(c, warm, 30, 58, 17, 5, 0); });
}

export const TALL = { w: 72, h: 112, foot: 106 };
export const WALK_FRAMES = 10;
/** Where each of them stands in the drawing of the two. */
export const PAIR = { w: 150, h: 134, foot: 130, old: 96, kid: 44, apart: 52 };
/** Heights of the child's hop, 2.5 apart. */
export const HOPS = 6;
/** The glass in the window of the last room. */
export const WINDOW = { x: 292, y: 72, w: 370, h: 262 };
/** SPOILER: the grown-ups. `tall` is Wren now, `old` is Tomas as he really is, and `kid` is Wren as he remembers them. */
function people(add: Add) {
  const WREN = '#6d2433', TOMAS = '#2b1c39', INK = '#1f1429', RIM = 'rgba(255,226,170,.8)';
  const grown = (c: CanvasRenderingContext2D, phase: number | null, coat: string, cap: boolean, reach = false) => {
    const x = 34, lean = cap ? 3 : reach ? 5 : 1.5, bob = phase === null ? 0 : Math.abs(Math.sin(phase)) * 1.6;
    c.strokeStyle = INK; c.lineWidth = 6;
    for (const k of [0, Math.PI]) {
      const swing = phase === null ? (k ? -4 : 4) : Math.sin(phase + k) * 12, lift = phase === null ? 0 : Math.max(0, Math.cos(phase + k)) * 5;
      c.beginPath(); c.moveTo(x, 74 - bob); c.quadraticCurveTo(x + swing * 0.4 + 2, 90, x + swing, TALL.foot - 2 - lift); c.lineTo(x + swing + 5, TALL.foot - 2 - lift); c.stroke();
    }
    const shape = (path: () => void, fill: string) => { c.beginPath(); path(); c.strokeStyle = RIM; c.lineWidth = 2.4; c.stroke(); c.fillStyle = fill; c.fill(); };
    const top = 36 - bob;
    shape(() => {
      c.moveTo(x - 7 + lean, top); c.lineTo(x + 8 + lean, top); c.quadraticCurveTo(x + 12, top + 18, x + 12, 84 - bob); c.lineTo(x - 12, 84 - bob); c.quadraticCurveTo(x - 12, top + 16, x - 7 + lean, top);
    }, coat);
    c.strokeStyle = coat; c.lineWidth = 7; c.beginPath(); c.moveTo(x + 4 + lean, top + 6);
    if (cap) c.quadraticCurveTo(x - 6, top + 18, x - 8, top + 28); else if (!reach) c.quadraticCurveTo(x + 8, top + 20, x + 21, top + 21);
    c.stroke();
    if (cap) { c.strokeStyle = '#e5383b'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(x - 5 + lean, top + 1); c.lineTo(x + 7 + lean, top + 1); c.stroke(); }
    shape(() => c.arc(x + 1.5 + lean, top - 9, 8, 0, 7), INK);
    if (cap) { c.fillStyle = '#cf4b45'; c.beginPath(); c.ellipse(x + lean, top - 15, 10, 4.8, -0.08, 0, 7); c.fill(); c.fillStyle = INK; c.fillRect(x + 4 + lean, top - 14, 10, 2.6); }
    else { c.fillStyle = INK; c.beginPath(); c.moveTo(x + 8 + lean, top - 15); c.quadraticCurveTo(x - 4, top - 24, x - 8, top - 9); c.quadraticCurveTo(x - 9, top - 1, x - 5 + lean, top - 1); c.lineTo(x + 2 + lean, top - 8); c.fill(); }
  };
  for (const [name, coat, cap] of [['tall', WREN, false], ['old', TOMAS, true]] as const) {
    add(`${name}.idle`, TALL.w, TALL.h, (c) => grown(c, null, coat, cap));
    for (let i = 0; i < WALK_FRAMES; i++) add(`${name}.walk${i}`, TALL.w, TALL.h, (c) => grown(c, (i / WALK_FRAMES) * Math.PI * 2, coat, cap));
  }
  add('tall.reach', TALL.w, TALL.h, (c) => grown(c, null, WREN, false, true));
  add('kid', 60, 130, (c, _w, h) => {
    c.strokeStyle = INK; c.lineWidth = 4; for (const x of [26, 33]) { c.beginPath(); c.moveTo(x, h - 16); c.lineTo(x, h - 4); c.stroke(); }
    c.fillStyle = '#e5383b'; c.beginPath(); c.moveTo(26, h - 36); c.lineTo(33, h - 36); c.lineTo(41, h - 13); c.lineTo(18, h - 13); c.fill();
    c.strokeStyle = '#e5383b'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(31, h - 32); c.lineTo(42, h - 40); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(29.5, h - 43, 7, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,240,215,.9)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(42, h - 40); c.quadraticCurveTo(48, h - 62, 44, h - 82); c.stroke();
    c.fillStyle = '#e5383b'; c.beginPath(); c.ellipse(44, h - 100, 13, 16, 0, 0, 7); c.fill();
  });
  // The two of them, hand in hand, drawn as one shape so that the light runs around both and no arm looks stuck on.
  const pair = (c: CanvasRenderingContext2D, phase: number | null, hop: number, who: 'both' | 'old' | 'kid' = 'both') => {
    // `step` moves a foot in a walk, and `hop` lifts the child off the ground.
    const step = (k: number, size: number) => (phase === null ? [0, 0] : [Math.sin(phase + k) * size, Math.max(0, Math.cos(phase + k)) * size * 0.4]) as [number, number];
    const [a, b, d, e] = [step(0, 10), step(Math.PI, 10), step(1, 6), step(1 + Math.PI, 6)], up = hop, hand = hop * 0.6;
    const line = (pts: number[][], w: number, fill: string) => ({ w, fill, path: () => { c.moveTo(pts[0]![0]!, pts[0]![1]!); for (const q of pts.slice(1)) c.lineTo(q[0]!, q[1]!); } });
    const area = (path: () => void, fill: string) => ({ w: 0, fill, path });
    const RED = '#e5383b', HAIR = '#3b2530', SKIN = '#e2bfa2';
    const old = [
      ...([[90, a], [102, b]] as const).flatMap(([x, [mx, my]]) => { const out = phase === null && x > 95 ? 6 : -6; return [line([[x, 98], [x + mx, 126 - my]], 7.5, INK), line([[x + mx + out, 127 - my], [x + mx, 127 - my]], 6, INK)]; }),
      line([[105, 53], [112, 66], [112, 80]], 8, TOMAS), area(() => c.arc(112, 84, 3.4, 0, 7), SKIN),
      area(() => { c.moveTo(87, 46); c.quadraticCurveTo(96, 42, 105, 46); c.quadraticCurveTo(110, 50, 110, 62); c.lineTo(114, 102); c.quadraticCurveTo(96, 108, 78, 102); c.lineTo(82, 62); c.quadraticCurveTo(82, 50, 87, 46); }, TOMAS),
      line([[87, 53], [76, 69 - hand * 0.5], [64, 82 - hand]], 8, TOMAS),
      area(() => c.ellipse(96, 32, 9, 10.5, 0, 0, 7), SKIN),
    ], kid = [
      ...([[40, d], [48, e]] as const).flatMap(([x, [mx, my]]) => [line([[x, 112 - up], [x + mx, 126 - my - up]], 4.5, INK), line([[x + mx - 3, 127 - my - up], [x + mx, 127 - my - up]], 4.5, INK)]),
      line([[41, 95 - up], [33, 90 - up], [29, 82 - up]], 4.8, RED), line([[47, 95 - up], [54, 91 - up * 0.8], [60, 85 - hand]], 4.8, RED),
      area(() => { c.moveTo(40, 91 - up); c.lineTo(48, 91 - up); c.quadraticCurveTo(52, 102 - up, 57, 114 - up); c.quadraticCurveTo(44, 118 - up, 31, 114 - up); c.quadraticCurveTo(36, 102 - up, 40, 91 - up); }, RED),
      area(() => c.arc(44, 81 - up, 8.6, 0, 7), HAIR), area(() => c.arc(29, 80 - up, 2.3, 0, 7), SKIN), area(() => c.arc(62, 84 - hand, 3.6, 0, 7), SKIN),
    ], parts = [...(who === 'kid' ? [] : old), ...(who === 'old' ? [] : kid)];
    for (const rim of [true, false]) for (const { w, fill, path } of parts) {
      c.beginPath(); path();
      if (w || rim) { c.strokeStyle = rim ? RIM : fill; c.lineWidth = w + (rim ? 2.6 : 0); c.stroke(); }
      if (!w) { c.fillStyle = rim ? RIM : fill; c.fill(); }
    }
    // They are looking at each other.
    if (who !== 'old') {
      c.fillStyle = SKIN; c.beginPath(); c.ellipse(47.5, 82 - up, 5.2, 6, 0, 0, 7); c.fill();
      c.fillStyle = HAIR; c.beginPath(); c.arc(43.5, 77.5 - up, 7.4, 3, 6.3); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(50, 81 - up, 1.1, 0, 7); c.fill();
    }
    if (who === 'kid') {
      // The balloon, in the other hand.
      c.strokeStyle = 'rgba(255,240,215,.95)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(29, 80 - up); c.quadraticCurveTo(21, 62 - up, 24, 42 - up); c.stroke();
      c.beginPath(); c.ellipse(24, 26 - up * 0.6, 12, 15, 0, 0, 7); c.strokeStyle = RIM; c.lineWidth = 2.6; c.stroke(); c.fillStyle = RED; c.fill();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(19.5, 20 - up * 0.6, 2.5, 4.6, 0.4, 0, 7); c.fill();
    }
    if (who === 'kid') return;
    c.fillStyle = '#f4efe8'; c.beginPath(); c.ellipse(103, 33, 3.4, 6.5, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(90.5, 37.5, 5, 2.6, -0.15, 0, 7); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(91, 31.5, 1.1, 0, 7); c.fill();
    c.fillStyle = '#cf4b45'; c.beginPath(); c.moveTo(86, 27); c.quadraticCurveTo(88, 17, 97, 18); c.quadraticCurveTo(107, 19, 106, 27); c.fill(); c.beginPath(); c.roundRect(79, 25.5, 15, 3.4, 1.7); c.fill();
    c.strokeStyle = RED; c.lineWidth = 5; c.beginPath(); c.moveTo(89, 45.5); c.quadraticCurveTo(96, 48.5, 104, 45); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(93, 47); c.lineTo(91, 56); c.stroke();
  };
  add('pair', 150, 134, (c) => pair(c, null, 0));
  for (let i = 0; i < WALK_FRAMES; i++) add(`pair.walk${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0));
  for (let i = 1; i <= HOPS; i++) add(`pair.hop${i}`, 150, 134, (c) => pair(c, null, i * 2.5));
  // Each of them alone, for the water. Drawn where they stand in the pair, so their hands meet when they are `PAIR.apart` from each other.
  for (const who of ['old', 'kid'] as const) {
    add(`true.${who}`, 150, 134, (c) => pair(c, null, 0, who));
    for (let i = 0; i < WALK_FRAMES; i++) add(`true.${who}.walk${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0, who));
  }
  // His hand goes up with the child's.
  for (const who of ['old', 'kid'] as const) for (let i = 1; i <= HOPS; i++) add(`true.${who}.hop${i}`, 150, 134, (c) => pair(c, null, i * 2.5, who));
  add('cap', TILE + 1, 14, (c, w) => {
    c.fillStyle = '#f6f4f1'; c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(1, 4, 8, 4); c.quadraticCurveTo(15, 0, 21, 4); c.quadraticCurveTo(w, 4, w, 12); c.quadraticCurveTo(24, 14, 19, 11); c.quadraticCurveTo(11, 15, 7, 11); c.fill();
  });

  // The room behind the whole story. The curtains have the tents' stripes, and the window stands where the sun was.
  const { x: wx, y: wy, w: ww, h: wh } = WINDOW;
  add('home.day', ww, wh, (c, w, h) => {
    const light = c.createLinearGradient(0, 0, 0, h); light.addColorStop(0, '#a9c4cc'); light.addColorStop(0.6, '#f6d7ae'); light.addColorStop(1, '#ffeccb');
    c.fillStyle = light; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(150,120,125,.55)'; c.beginPath(); c.moveTo(0, h - 42); c.quadraticCurveTo(150, h - 84, w, h - 36); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.strokeStyle = 'rgba(110,85,95,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(166, h - 62); c.lineTo(166, h - 122); c.moveTo(166, h - 92); c.lineTo(148, h - 116); c.moveTo(166, h - 100); c.lineTo(184, h - 126); c.stroke();
  });
  add('home.night', ww, wh, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#171233'); g.addColorStop(1, '#3d335f');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = seeded(5); for (let i = 0; i < 40; i++) { c.globalAlpha = 0.2 + r() * 0.5; c.fillStyle = '#fff3dc'; c.beginPath(); c.arc(r() * w, r() * h * 0.55, 0.5 + r() * 0.8, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.fillStyle = '#221b3b'; c.fillRect(0, 318 - wy, w, h);
  });
  add('home.room', 960, 540, (c, w, h) => {
    const wall = c.createLinearGradient(0, 0, w, h); wall.addColorStop(0, '#8b7078'); wall.addColorStop(1, '#5a4655');
    c.fillStyle = wall; c.fillRect(0, 0, w, h);
    c.fillStyle = '#41303f'; c.fillRect(0, 470, w, 70); c.fillStyle = '#a58a86'; c.fillRect(0, 460, w, 10);
    // A rug under them both.
    c.fillStyle = '#7a3f47'; c.beginPath(); c.ellipse(482, 500, 250, 26, 0, 0, 7); c.fill(); c.strokeStyle = '#d9b48f'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(482, 500, 234, 21, 0, 0, 7); c.stroke();
    // The glass is a hole. What is seen in it is drawn behind: see Window.ts.
    c.clearRect(wx, wy, ww, wh);
    c.strokeStyle = '#e9dccb'; c.lineWidth = 9; c.strokeRect(wx, wy, ww, wh); c.lineWidth = 3.5; c.beginPath(); c.moveTo(wx, wy + 70); c.lineTo(wx + ww, wy + 70); c.stroke();
    c.fillStyle = '#e9dccb'; c.beginPath(); c.roundRect(wx - 16, wy + wh, ww + 32, 11, 3); c.fill(); c.fillStyle = 'rgba(40,20,40,.25)'; c.fillRect(wx - 10, wy + wh + 11, ww + 20, 4);
    for (const side of [0, 1]) for (let i = 0; i < 4; i++) {
      const x0 = side ? wx + ww - 14 + i * 14 : wx - 42 + i * 14, tie = side ? 1 : -1;
      c.fillStyle = i % 2 ? '#c9605a' : '#efdcc0';
      c.beginPath(); c.moveTo(x0, 30); c.lineTo(x0 + 14.5, 30); c.quadraticCurveTo(x0 + 14.5 + tie * 7, 230, x0 + 14.5 + tie * 3, 392); c.lineTo(x0 + tie * 3, 392); c.quadraticCurveTo(x0 + tie * 7, 230, x0, 30); c.fill();
    }
    c.fillStyle = '#3a2b3b'; c.beginPath(); c.roundRect(wx - 58, 23, ww + 116, 8, 4); c.fill(); for (const x of [wx - 58, wx + ww + 58]) { c.beginPath(); c.arc(x, 27, 7, 0, 7); c.fill(); }
    // The door, open a little, with the corridor's light behind it.
    c.fillStyle = '#33253a'; c.fillRect(20, 118, 118, 344); c.fillStyle = '#f7dfb4'; c.fillRect(28, 126, 102, 336); c.fillStyle = '#6b4c50'; c.beginPath(); c.moveTo(28, 126); c.lineTo(112, 134); c.lineTo(112, 470); c.lineTo(28, 462); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 3; c.strokeRect(42, 156, 54, 110); c.strokeRect(42, 292, 54, 130); c.fillStyle = '#e0b25a'; c.beginPath(); c.arc(103, 300, 4, 0, 7); c.fill();
    // A small table on each side, and a shelf.
    for (const [x, tw, top] of [[152, 84, 402], [772, 138, 398]] as const) { c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(x, top, tw, 8, 3); c.fill(); c.fillRect(x + 10, top + 6, 7, 482 - top - 6); c.fillRect(x + tw - 17, top + 6, 7, 482 - top - 6); }
    c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(738, 292, 160, 7, 3); c.fill(); for (const x of [758, 872]) c.fillRect(x, 299, 5, 12);
    // Tea, in a cup with one handle.
    c.strokeStyle = '#efe4d0'; c.lineWidth = 3; c.beginPath(); c.arc(799, 388, 5, -1.5, 1.5); c.stroke(); c.fillStyle = '#efe4d0'; c.beginPath(); c.roundRect(780, 379, 19, 18, [2, 2, 6, 6]); c.fill(); c.fillRect(775, 396, 30, 2.5);
    // The clock that has been ticking all along. Its hands are drawn by the scene.
    c.fillStyle = '#efe4d0'; c.beginPath(); c.arc(196, 150, 31, 0, 7); c.fill(); c.strokeStyle = '#3a2b3b'; c.lineWidth = 5; c.stroke();
    c.lineWidth = 2; for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; c.beginPath(); c.moveTo(196 + Math.sin(a) * 25, 150 - Math.cos(a) * 25); c.lineTo(196 + Math.sin(a) * (k % 3 ? 23 : 20), 150 - Math.cos(a) * (k % 3 ? 23 : 20)); c.stroke(); }
  });
  add('home.balloon', 40, 50, (c) => { c.fillStyle = '#e5383b'; c.beginPath(); c.ellipse(20, 21, 15, 18.5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(20, 38); c.lineTo(15.5, 44); c.lineTo(24.5, 44); c.fill(); c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(14, 14, 3.4, 6, 0.5, 0, 7); c.fill(); });
  const lit = (c: CanvasRenderingContext2D, fill: string, path: () => void, rim = 2.4) => { c.beginPath(); path(); c.strokeStyle = 'rgba(255,230,185,.6)'; c.lineWidth = rim; c.stroke(); c.fillStyle = fill; c.fill(); };
  const stroke = (c: CanvasRenderingContext2D, colour: string, size: number, path: () => void) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); path(); c.stroke(); };
  // Both sit in textures 240 by 270, with the floor at the bottom edge. Arms and heads are apart, so that they can move.
  add('home.tomas', 240, 270, (c, _w, h) => {
    c.fillStyle = '#33253a'; for (const x of [70, 196]) c.fillRect(x, h - 22, 10, 22);
    // The armchair, seen from the side: its back, and then the seat.
    c.fillStyle = '#5e4454'; c.beginPath(); c.moveTo(150, 72); c.quadraticCurveTo(156, 48, 186, 50); c.quadraticCurveTo(218, 52, 218, 84); c.lineTo(212, 246); c.lineTo(146, 246); c.fill();
    c.fillStyle = '#6a4d5e'; c.beginPath(); c.roundRect(64, 184, 140, 64, 12); c.fill();
    // Far leg, near leg, shoes.
    stroke(c, '#1c1427', 20, () => { c.moveTo(140, 172); c.lineTo(80, 173); c.lineTo(76, h - 18); });
    stroke(c, '#2a2038', 22, () => { c.moveTo(142, 176); c.lineTo(66, 177); c.lineTo(60, h - 18); });
    c.fillStyle = '#17101f'; c.beginPath(); c.roundRect(50, h - 15, 36, 13, 6); c.fill(); c.beginPath(); c.roundRect(32, h - 15, 40, 14, 6); c.fill();
    // His coat. It fits him.
    lit(c, '#3a2849', () => { c.moveTo(112, 98); c.quadraticCurveTo(134, 86, 156, 102); c.quadraticCurveTo(172, 136, 170, 188); c.lineTo(88, 190); c.quadraticCurveTo(82, 176, 92, 166); c.quadraticCurveTo(106, 152, 104, 128); c.quadraticCurveTo(104, 110, 112, 98); });
    c.fillStyle = '#e0a83a'; for (const y of [122, 140, 158]) { c.beginPath(); c.arc(112 - (y - 122) * 0.12, y, 2.3, 0, 7); c.fill(); }
  });
  /** The near arm of the chair goes in front of him, so that he sits in it and not on it. */
  add('home.arm', 240, 270, (c, _w, h) => {
    c.fillStyle = '#75566a'; c.beginPath(); c.roundRect(104, 176, 106, h - 196, 10); c.fill();
    c.fillStyle = '#8a677b'; c.beginPath(); c.roundRect(94, 162, 118, 23, 11); c.fill(); c.fillStyle = 'rgba(255,235,200,.16)'; c.beginPath(); c.roundRect(100, 164, 104, 5, 3); c.fill();
  });
  for (const [name, open] of [['home.tomas.head', false], ['home.tomas.look', true]] as const) add(name, 90, 90, (c) => {
    // Neck at 48,78.
    c.fillStyle = '#d3ad8f'; c.beginPath(); c.roundRect(40, 58, 19, 22, 5); c.fill();
    c.fillStyle = '#f4efe8'; c.beginPath(); c.ellipse(58, 44, 13, 18, 0.1, 0, 7); c.fill();
    lit(c, '#e2bfa2', () => { c.ellipse(43, 44, 19, 22, 0, 0, 7); }, 1.8);
    c.fillStyle = '#e2bfa2'; c.beginPath(); c.ellipse(25, 47, 6, 4.6, 0.25, 0, 7); c.fill();
    c.fillStyle = '#f4efe8'; c.beginPath(); c.ellipse(57, 45, 7.5, 14, 0.12, 0, 7); c.fill(); c.fillStyle = '#d9b295'; c.beginPath(); c.ellipse(52, 46, 4, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#f4efe8'; c.beginPath(); c.ellipse(30, 56, 9.5, 4.6, -0.12, 0, 7); c.fill();
    stroke(c, '#f4efe8', 2.6, () => { c.moveTo(29, open ? 34 : 36); c.lineTo(38, open ? 33 : 37); });
    if (open) { c.fillStyle = '#3f2a30'; c.beginPath(); c.arc(34, 41, 2.3, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(33.3, 40.2, 0.8, 0, 7); c.fill(); stroke(c, '#a9645c', 1.7, () => { c.moveTo(28, 62); c.quadraticCurveTo(33, 65.5, 38, 61); }); }
    else stroke(c, '#5b3d3a', 1.8, () => { c.moveTo(30, 42); c.quadraticCurveTo(34, 44.5, 38, 42); });
    c.fillStyle = '#cf4b45'; c.beginPath(); c.moveTo(20, 30); c.quadraticCurveTo(24, 11, 48, 13); c.quadraticCurveTo(70, 15, 67, 30); c.quadraticCurveTo(44, 25, 20, 30); c.fill();
    c.fillStyle = '#9c3338'; c.beginPath(); c.roundRect(10, 26, 26, 5.5, 3); c.fill();
    // The red scarf.
    stroke(c, '#e5383b', 11, () => { c.moveTo(36, 78); c.quadraticCurveTo(48, 83, 61, 77); }); stroke(c, '#c92f34', 9, () => { c.moveTo(42, 81); c.lineTo(39, 88); });
  });
  add('home.wren', 240, 270, (c, _w, h) => {
    // A visitor's chair, pulled up close: back leg and back in one, a cushion, and a seat.
    stroke(c, '#33253a', 8, () => { c.moveTo(50, 104); c.quadraticCurveTo(60, 160, 60, 192); c.lineTo(52, h - 4); c.moveTo(126, 196); c.lineTo(130, h - 4); });
    stroke(c, '#5e4454', 13, () => { c.moveTo(55, 106); c.quadraticCurveTo(62, 134, 63, 158); });
    c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(54, 190, 82, 9, 4); c.fill(); c.fillStyle = '#5e4454'; c.beginPath(); c.roundRect(58, 183, 78, 9, 4); c.fill();
    // Legs. The knee is round, and the trousers stop above the shoes.
    stroke(c, '#1c2438', 19, () => { c.moveTo(94, 173); c.lineTo(143, 174); c.quadraticCurveTo(150, 174, 150, 184); c.lineTo(146, h - 20); });
    stroke(c, '#2b3753', 21, () => { c.moveTo(92, 174); c.lineTo(155, 176); c.quadraticCurveTo(164, 176, 164, 187); c.lineTo(161, h - 20); });
    c.fillStyle = '#17101f'; for (const x of [138, 152]) { c.beginPath(); c.moveTo(x, h - 2); c.lineTo(x, h - 13); c.quadraticCurveTo(x + 10, h - 19, x + 20, h - 13); c.quadraticCurveTo(x + 36, h - 10, x + 36, h - 2); c.fill(); }
    // The jumper: a straight back, a rounded shoulder, and a hem that folds over the lap.
    lit(c, '#8c2f3a', () => {
      c.moveTo(91, 93); c.quadraticCurveTo(76, 97, 72, 116); c.quadraticCurveTo(67, 146, 71, 178); c.quadraticCurveTo(72, 187, 82, 187);
      c.lineTo(104, 187); c.quadraticCurveTo(122, 186, 121, 170); c.quadraticCurveTo(128, 136, 118, 110); c.quadraticCurveTo(115, 98, 107, 93); c.closePath();
    });
    stroke(c, '#74242f', 5, () => { c.moveTo(77, 184); c.lineTo(106, 184); c.quadraticCurveTo(118, 183, 118.5, 171); });
    // The collar goes in front of the neck.
    stroke(c, '#a63a46', 8, () => { c.moveTo(91, 94); c.quadraticCurveTo(99, 99, 108, 94); });
  });
  for (const [name, open] of [['home.wren.head', false], ['home.wren.look', true]] as const) add(name, 90, 90, (c) => {
    // Neck at 40,78.
    c.fillStyle = '#c99a7a'; c.beginPath(); c.roundRect(32, 58, 15, 22, 5); c.fill();
    c.fillStyle = '#33202b'; c.beginPath(); c.moveTo(56, 20); c.quadraticCurveTo(28, 10, 18, 36); c.quadraticCurveTo(12, 62, 24, 74); c.quadraticCurveTo(40, 72, 40, 50); c.fill();
    lit(c, '#dcae8d', () => c.ellipse(48, 44, 17, 21, 0, 0, 7), 1.8);
    c.fillStyle = '#dcae8d'; c.beginPath(); c.ellipse(64, 47, 4.4, 3.6, -0.2, 0, 7); c.fill();
    c.fillStyle = '#3b2530'; c.beginPath(); c.moveTo(62, 30); c.quadraticCurveTo(56, 15, 36, 18); c.quadraticCurveTo(17, 24, 20, 52); c.quadraticCurveTo(22, 66, 32, 68); c.quadraticCurveTo(38, 54, 37, 42); c.quadraticCurveTo(50, 40, 62, 30); c.fill();
    if (open) { c.fillStyle = '#3f2a30'; c.beginPath(); c.arc(56, 43, 2.2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(56.8, 42.2, 0.8, 0, 7); c.fill(); }
    else stroke(c, '#5b3d3a', 1.8, () => { c.moveTo(52, 43); c.quadraticCurveTo(56, 40, 60, 43); });
    stroke(c, '#5b3d3a', 1.5, () => { c.moveTo(52, 37); c.quadraticCurveTo(56, 35, 60, 36.5); }); stroke(c, '#a9645c', 1.8, () => { c.moveTo(53, 55); c.quadraticCurveTo(57, 58, 62, 54); });
  });
}

/** Every moving piece of scenery is its own texture, so it can be animated or replaced alone. */
function scenery(add: Add, at: (n: string) => string, p: Palette) {
  add(at('night'), 960, 540, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#120d24'); g.addColorStop(1, '#33294f');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = seeded(11);
    for (let i = 0; i < 130; i++) { c.globalAlpha = 0.25 + r() * 0.6; c.fillStyle = '#fff3dc'; c.beginPath(); c.arc(r() * w, r() * h * 0.8, 0.5 + r() * 1.1, 0, 7); c.fill(); }
  });
  add(at('hills'), 1200, 130, (c) => {
    c.fillStyle = p.far; c.beginPath(); c.moveTo(0, 50); c.bezierCurveTo(260, 0, 520, 66, 1200, 14); c.lineTo(1200, 130); c.lineTo(0, 130); c.fill();
  });
  add(at('rim'), WHEEL.size, WHEEL.size, (c, w) => {
    const m = w / 2, r = WHEEL.r;
    c.strokeStyle = p.far; c.lineWidth = 7; c.beginPath(); c.arc(m, m, r, 0, 7); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.arc(m, m, r - 18, 0, 7); c.stroke();
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); c.stroke(); }
    c.fillStyle = p.far; c.beginPath(); c.arc(m, m, 13, 0, 7); c.fill();
  });
  add(at('stand'), 200, 320, (c) => { c.strokeStyle = p.far; c.lineWidth = 10; c.beginPath(); c.moveTo(15, 320); c.lineTo(100, 5); c.lineTo(185, 320); c.stroke(); });
  add(at('cab'), 24, 22, (c) => { c.fillStyle = p.far; c.beginPath(); c.roundRect(1, 3, 22, 18, [3, 3, 9, 9]); c.fill(); });
  for (const kind of ['mid', 'near'] as const) {
    const { w: tw, h: full } = TENTS[kind];
    add(at(`tent.${kind}`), tw, full, (c) => {
      const x = tw / 2, th = full - 30, base = full;
      c.fillStyle = p[kind];
      c.beginPath(); c.moveTo(x, base - th);
      c.quadraticCurveTo(x + tw * 0.16, base - th * 0.62, x + tw / 2, base - th * 0.5);
      c.lineTo(x + tw * 0.45, base); c.lineTo(x - tw * 0.45, base); c.lineTo(x - tw / 2, base - th * 0.5);
      c.quadraticCurveTo(x - tw * 0.16, base - th * 0.62, x, base - th); c.fill();
      c.fillRect(x - 1.5, base - th - 28, 3, 30);
      c.beginPath(); c.moveTo(x + 1, base - th - 28); c.lineTo(x + 24, base - th - 20); c.lineTo(x + 1, base - th - 13); c.fill();
      c.fillStyle = 'rgba(255,225,180,.09)';
      for (const k of [-0.3, 0, 0.3]) { c.beginPath(); c.moveTo(x, base - th); c.lineTo(x + tw * (k - 0.07), base); c.lineTo(x + tw * (k + 0.07), base); c.fill(); }
    });
  }
  add(at('string'), STRING.w, STRING.sag + 6, (c, w) => { c.strokeStyle = p.near; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 2); c.quadraticCurveTo(w / 2, 2 + STRING.sag * 2, w, 2); c.stroke(); });
  // Tall enough that its foot is always out of sight behind the ground.
  add(at('pole'), 34, 500, (c) => {
    c.fillStyle = p.near;
    c.beginPath(); c.moveTo(14.5, 14); c.lineTo(19.5, 14); c.lineTo(21, 500); c.lineTo(13, 500); c.fill();
    c.beginPath(); c.arc(17, 10, 5, 0, 7); c.fill();
    c.fillRect(11, 19, 12, 4);
    c.fillStyle = 'rgba(255,225,180,.14)';
    for (let y = 40; y < 500; y += 34) { c.beginPath(); c.moveTo(14, y + 9); c.lineTo(20.3, y); c.lineTo(20.3, y + 11); c.lineTo(14, y + 20); c.fill(); }
  });
  add(at('bulb'), 20, 20, (c) => {
    c.fillStyle = p.light; c.globalAlpha = 0.25; c.beginPath(); c.arc(10, 10, 9, 0, 7); c.fill();
    c.globalAlpha = 1; c.beginPath(); c.arc(10, 10, 3, 0, 7); c.fill();
  });

  // The Midway's own skyline: a helter-skelter and a row of stalls.
  add(at('tower'), 130, 330, (c, w, h) => {
    c.fillStyle = p.mid; c.beginPath(); c.moveTo(48, 70); c.lineTo(82, 70); c.lineTo(100, h); c.lineTo(30, h); c.fill();
    c.beginPath(); c.moveTo(65, 18); c.lineTo(92, 72); c.lineTo(38, 72); c.fill(); c.fillRect(63.5, 0, 3, 22);
    c.beginPath(); c.moveTo(66, 0); c.lineTo(88, 7); c.lineTo(66, 14); c.fill();
    c.strokeStyle = 'rgba(255,225,180,.16)'; c.lineWidth = 9;
    for (let y = 100; y < h; y += 46) { c.beginPath(); c.moveTo(40 - (y - 70) * 0.05, y); c.quadraticCurveTo(w / 2, y + 34, 92 + (y - 70) * 0.06, y + 16); c.stroke(); }
    c.fillStyle = p.light; c.globalAlpha = 0.7; c.beginPath(); c.arc(65, 88, 5, 0, 7); c.fill(); c.globalAlpha = 1;
  });
  add(at('stall'), 230, 150, (c, w, h) => {
    c.fillStyle = p.near; c.fillRect(18, 50, 8, h); c.fillRect(w - 26, 50, 8, h); c.fillRect(14, 104, w - 28, h);
    c.beginPath(); c.moveTo(24, 12); c.lineTo(w - 24, 12); c.lineTo(w, 52); c.lineTo(0, 52); c.fill();
    for (let i = 0; i < 8; i++) { c.beginPath(); c.arc((i + 0.5) * (w / 8), 52, w / 16, 0, Math.PI); c.fill(); }
    c.fillStyle = 'rgba(255,225,180,.12)';
    for (let i = 0; i < 8; i += 2) { c.beginPath(); c.moveTo(24 + (i * (w - 48)) / 8, 12); c.lineTo(24 + ((i + 1) * (w - 48)) / 8, 12); c.lineTo(((i + 1) * w) / 8, 52); c.arc((i + 0.5) * (w / 8), 52, w / 16, 0, Math.PI); c.fill(); }
    c.fillStyle = p.light; c.globalAlpha = 0.16; c.fillRect(26, 66, w - 52, 38); c.globalAlpha = 1;
  });
  // The moon stands exactly where the sun will be, and becomes it.
  add('moon', 400, 400, (c) => {
    const g = c.createRadialGradient(200, 200, 60, 200, 200, 200); g.addColorStop(0, 'rgba(255,240,214,.42)'); g.addColorStop(0.45, 'rgba(255,240,214,.12)'); g.addColorStop(1, 'rgba(255,240,214,0)');
    c.fillStyle = g; c.fillRect(0, 0, 400, 400);
    c.fillStyle = '#fff1d6'; c.beginPath(); c.arc(200, 200, 70, 0, 7); c.fill();
    c.fillStyle = 'rgba(170,140,150,.2)'; for (const [x, y, q] of [[178, 180, 15], [222, 214, 21], [206, 164, 8], [180, 230, 10], [236, 176, 7]] as const) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
  });
  add('field', 1200, 200, (c, w, h) => {
    c.fillStyle = '#0f0b1c'; c.beginPath(); c.moveTo(0, 22); c.bezierCurveTo(300, 12, 700, 26, w, 16); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    const q = seeded(5); c.strokeStyle = '#0f0b1c';
    for (let i = 0; i < 520; i++) { const x = q() * w, t = 5 + q() * 13; c.lineWidth = 1 + q(); c.beginPath(); c.moveTo(x, 26); c.quadraticCurveTo(x + 2, 22 - t * 0.5, x + (q() - 0.3) * 9, 21 - t); c.stroke(); }
    c.fillStyle = 'rgba(190,190,235,.12)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(60 + i * 135 + q() * 40, 52 + q() * 34, 34 + q() * 26, 3.5, 0, 0, 7); c.fill(); }
  });
  add('lamp', 40, 130, (c) => {
    c.fillStyle = PALETTES[2]!.near; c.fillRect(18, 34, 4, 96); c.fillRect(13, 124, 14, 6); c.fillRect(12, 32, 16, 3);
    c.beginPath(); c.moveTo(11, 12); c.lineTo(29, 12); c.lineTo(20, 3); c.fill();
    c.strokeStyle = PALETTES[2]!.near; c.lineWidth = 2; c.strokeRect(13, 13, 14, 19);
  });
  add('fence', 120, 40, (c) => {
    c.strokeStyle = PALETTES[2]!.near; c.lineWidth = 4;
    for (const x of [8, 60, 112]) { c.beginPath(); c.moveTo(x, 40); c.lineTo(x + 1, 6); c.stroke(); }
    c.lineWidth = 3; c.beginPath(); c.moveTo(2, 15); c.lineTo(118, 13); c.moveTo(2, 28); c.lineTo(118, 27); c.stroke();
  });
  add('tuft', 60, 26, (c) => {
    c.strokeStyle = PALETTES[2]!.near; const q = seeded(9);
    for (let i = 0; i < 15; i++) { c.lineWidth = 1.2 + q(); const x = 8 + q() * 44; c.beginPath(); c.moveTo(x, 26); c.quadraticCurveTo(x, 16, x + (q() - 0.4) * 16, 4 + q() * 11); c.stroke(); }
  });
  add('duck', 100, 76, (c) => {
    c.strokeStyle = '#8d93a8'; c.lineWidth = 4; c.beginPath(); c.moveTo(50, 50); c.lineTo(50, 76); c.stroke();
    c.fillStyle = '#f2c14e'; c.beginPath(); c.moveTo(20, 26); c.lineTo(80, 26); c.quadraticCurveTo(84, 58, 52, 60); c.quadraticCurveTo(16, 60, 8, 22); c.quadraticCurveTo(14, 28, 20, 26); c.fill();
    c.beginPath(); c.arc(86, 17, 12, 0, 7); c.fill(); c.fillRect(74, 18, 12, 18);
    c.fillStyle = '#d9772b'; c.beginPath(); c.moveTo(96, 14); c.lineTo(100, 19); c.lineTo(95, 23); c.fill();
    c.fillStyle = '#d9a032'; c.beginPath(); c.ellipse(46, 42, 17, 9, 0.15, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(20, 26, 58, 2.5);
    c.fillStyle = p.ink; c.beginPath(); c.arc(89, 14, 2, 0, 7); c.fill();
  });
  add('striker', 60, 300, (c, w, h) => {
    c.fillStyle = PALETTES[2]!.near; c.fillRect(20, 30, 20, h); c.fillStyle = PALETTES[2]!.trimA; c.fillRect(26, 44, 8, h);
    c.fillStyle = PALETTES[2]!.trimB; for (let y = 60; y < h; y += 28) c.fillRect(20, y, 20, 4);
    c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(30, 26, 15, Math.PI, 0); c.lineTo(48, 32); c.lineTo(12, 32); c.fill(); c.beginPath(); c.arc(30, 35, 4, 0, 7); c.fill();
    c.fillStyle = p.trimB; c.fillRect(w / 2 - 6, h - 26, 12, 8);
  });
  // Rides. The flat top of each lines up with the block the player stands on.
  add('horse', 100, 150, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, 'rgba(255,223,154,0)'); g.addColorStop(1, p.light);
    c.strokeStyle = g; c.lineWidth = 4; c.beginPath(); c.moveTo(50, 0); c.lineTo(50, 90); c.stroke();
    c.fillStyle = p.trimA;
    c.beginPath(); c.moveTo(22, 84); c.quadraticCurveTo(50, 92, 72, 82); c.quadraticCurveTo(78, 72, 84, 66); c.lineTo(97, 78); c.quadraticCurveTo(96, 85, 88, 82);
    c.quadraticCurveTo(84, 104, 70, 108); c.lineTo(32, 108); c.quadraticCurveTo(18, 104, 22, 84); c.fill();
    c.strokeStyle = p.trimA; c.lineWidth = 6;
    for (const [a, b, d, e] of [[32, 104, 20, 124], [38, 106, 44, 128], [66, 106, 84, 118], [60, 106, 58, 130]] as const) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
    c.strokeStyle = p.trimB; c.lineWidth = 5; c.beginPath(); c.moveTo(22, 86); c.quadraticCurveTo(8, 92, 12, 110); c.stroke();
    c.beginPath(); c.moveTo(80, 68); c.lineTo(72, 84); c.stroke();
    c.fillStyle = p.trimB; c.beginPath(); c.roundRect(20, 80, 60, 12, 5); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(22, 80, 56, 2);
    c.fillStyle = p.ink; c.beginPath(); c.arc(88, 75, 1.6, 0, 7); c.fill();
  });
  for (const [name, body, trim] of [['boat', p.trimB, p.trimA], ['gondola', p.near, p.trimB]] as const) {
    add(name, 110, 190, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, 'rgba(251,230,194,0)'); g.addColorStop(1, 'rgba(251,230,194,.8)');
      c.strokeStyle = g; c.lineWidth = 2.5; c.beginPath(); c.moveTo(55, 0); c.lineTo(13, 152); c.moveTo(55, 0); c.lineTo(97, 152); c.stroke();
      c.fillStyle = body; c.beginPath(); c.moveTo(10, 150); c.lineTo(100, 150); c.quadraticCurveTo(94, 184, 55, 184); c.quadraticCurveTo(16, 184, 10, 150); c.fill();
      c.fillStyle = trim; c.beginPath(); c.roundRect(8, 150, 94, 7, 3); c.fill();
      c.beginPath(); c.arc(55, 169, 6, 0, 7); c.fill();
    });
  }
  add('vent', 60, 22, (c, w) => {
    c.fillStyle = p.light;
    for (let i = 0; i < 5; i++) { const h = 8 + (i % 3) * 5; c.beginPath(); c.roundRect(4 + i * 11, 22 - h, 8, h, 2); c.fill(); }
    c.fillStyle = 'rgba(31,20,41,.45)'; c.fillRect(0, 18, w, 4);
  });
  add('bench', 70, 70, (c) => {
    c.strokeStyle = p.ground; c.fillStyle = p.ground; c.lineWidth = 4;
    c.beginPath(); c.moveTo(12, 70); c.lineTo(12, 44); c.moveTo(46, 70); c.lineTo(46, 44); c.moveTo(62, 70); c.lineTo(62, 14); c.stroke();
    c.fillRect(6, 54, 46, 5); c.fillRect(6, 42, 46, 4);
    c.beginPath(); c.moveTo(54, 14); c.lineTo(70, 14); c.lineTo(66, 3); c.lineTo(58, 3); c.fill();
  });
  add('lantern', 34, 44, (c) => {
    c.strokeStyle = p.trimA; c.lineWidth = 1.5; c.beginPath(); c.arc(17, 7, 5, Math.PI, 0); c.stroke();
    c.fillStyle = '#ffcf7a'; c.beginPath(); c.roundRect(6, 9, 22, 27, 9); c.fill();
    c.fillStyle = '#fff1c9'; c.beginPath(); c.ellipse(17, 24, 5, 8, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(140,60,40,.35)'; c.lineWidth = 1; for (const y of [16, 22, 28]) { c.beginPath(); c.moveTo(6.5, y); c.lineTo(27.5, y); c.stroke(); }
    c.fillStyle = p.trimB; c.fillRect(9, 7, 16, 4); c.fillRect(9, 34, 16, 4);
  });
  add('puff', 24, 24, (c) => {
    const g = c.createRadialGradient(12, 12, 1, 12, 12, 12); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 24, 24);
  });
  add('ring', 160, 48, (c) => { c.strokeStyle = 'rgba(255,240,210,.95)'; c.lineWidth = 5; c.beginPath(); c.ellipse(80, 24, 74, 19, 0, 0, 7); c.stroke(); });
  add('curtain', 960, 600, (c, w) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? p.trimB : p.trimA; c.beginPath(); c.roundRect(i * 60, 0, 60, 590, [0, 0, 30, 30]); c.fill();
      const g = c.createLinearGradient(i * 60, 0, i * 60 + 60, 0); g.addColorStop(0, 'rgba(31,20,41,.28)'); g.addColorStop(0.5, 'rgba(31,20,41,0)'); g.addColorStop(1, 'rgba(31,20,41,.28)');
      c.fillStyle = g; c.beginPath(); c.roundRect(i * 60, 0, 60, 590, [0, 0, 30, 30]); c.fill();
    }
    c.fillStyle = 'rgba(31,20,41,.15)'; c.fillRect(0, 0, w, 540);
  });
}

/**
 * A small figure in a coat far too big, flat cap pulled low. The face is never
 * shown. SPOILER: it must read as a child on first play and an old man on second.
 * The loose end of the scarf is not drawn here: scenes/Hero.ts moves it live.
 */
function figure(c: CanvasRenderingContext2D, pose: Pose, p: Palette) {
  const { legs = [-3, 3], lift = [0, 0], lean = 1, arm = 0, flare = 0, sink = 0, nod = 0, shrug = 0, hand, sit } = pose;
  const x = 32, foot = PLAYER_ART.foot, hip = foot - 9 + sink * 0.5, neck = foot - PLAYER_ART.neck + sink - shrug;
  const outline = (path: () => void, fill: string) => {
    c.beginPath(); path(); c.strokeStyle = 'rgba(255,226,170,.8)'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = fill; c.fill();
  };
  c.strokeStyle = p.ink; c.lineWidth = 4.6;
  if (sit) { c.beginPath(); c.moveTo(x, hip - 1); c.lineTo(x + 11, hip); c.lineTo(x + 11, foot - 2); c.lineTo(x + 14, foot - 2); c.stroke(); }
  else legs.forEach((dx, i) => {
    const fy = foot - 2 - lift[i as 0 | 1];
    c.beginPath(); c.moveTo(x + (i ? 2.5 : -2.5), hip - 3); c.quadraticCurveTo(x + dx * 0.4 + 2, (hip + fy) / 2, x + dx, fy); c.lineTo(x + dx + 3, fy); c.stroke();
  });
  const hem = sit ? hip + 3 : foot - 6 + sink * 0.4 - Math.max(0, flare - 5) * 0.7;
  outline(() => {
    c.moveTo(x - 5 + lean, neck); c.lineTo(x + 6 + lean, neck);
    c.quadraticCurveTo(x + 11 + flare * 0.7, neck + 10, x + 13 + flare, hem);
    c.quadraticCurveTo(x + flare * 0.3, hem + 4 - Math.max(0, flare) * 0.9, x - 13 - flare, hem);
    c.quadraticCurveTo(x - 10 - flare * 0.7, neck + 9, x - 5 + lean, neck);
  }, p.coat);
  c.strokeStyle = 'rgba(255,226,170,.28)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 3 + lean, neck + 3); c.quadraticCurveTo(x + 5, neck + 12, x + 4, hem + 1); c.stroke();
  // Sleeves, longer than the arms.
  c.strokeStyle = p.ink; c.lineWidth = 6; c.beginPath(); c.moveTo(x + lean, neck + 4);
  if (hand === 'back') c.quadraticCurveTo(x - 9, neck + 8, x - 7, neck + 14);
  else if (hand === 'up') c.lineTo(x + 5, neck - 17);
  else if (hand === 'belly') { c.quadraticCurveTo(x - 7, neck + 13, x + 5, foot - PLAYER_ART.neck + 17); }
  else if (hand === 'eye') { c.lineTo(x + 11, neck + 6); c.lineTo(x + 9 + lean, neck - 5); }
  else if (flare > 9) { c.moveTo(x - 17, neck - 1); c.quadraticCurveTo(x + lean, neck + 7, x + 20, neck - 2); }
  else c.quadraticCurveTo(x + 2 + Math.sin(arm) * 6, neck + 4 + Math.cos(arm) * 5, x + 2 + Math.sin(arm) * 13, neck + 4 + Math.cos(arm) * 11);
  c.stroke();
  c.strokeStyle = p.balloon; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 4 + lean, neck + 0.5); c.lineTo(x + 6 + lean, neck + 0.5); c.stroke();
  c.save(); c.translate(x + lean, neck - 1); c.rotate(nod); c.translate(-x - lean, 1 - neck);
  outline(() => { c.arc(x + 1 + lean, neck - 7.5, 7, 0, 7); }, p.ink);
  c.fillStyle = p.trimB; c.beginPath(); c.ellipse(x + lean, neck - 11.5, 9, 4.6, -0.08, 0, 7); c.fill();
  c.fillStyle = p.ink; c.beginPath(); c.roundRect(x + 3 + lean, neck - 10.5, 9.5, 2.6, 1.3); c.fill();
  c.restore();
  // The hand is in front of his face.
  if (hand === 'eye') { c.strokeStyle = p.coat; c.lineWidth = 5.4; c.beginPath(); c.moveTo(x + 11, neck + 6); c.lineTo(x + 8.5 + lean, neck - 5); c.stroke(); }
}
