import type Phaser from 'phaser';
import { TILE } from '../core/room.ts';
import type { Item } from '../content/oddities.ts';
import type { Shut } from '../core/types.ts';
import { CUSTOM } from './custom.ts';
import { PALETTES, type Palette } from './palettes.ts';

// All the textures. To replace one, put a file with the same name in art/custom/.
export const LITE = import.meta.env.DEV && new URLSearchParams(location.search).has('lite');
// Safari and Firefox don't have deviceMemory, so this only catches some phones
function weak(): boolean { return typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4; }
// ?lite is dev only, it keeps the browser tests quick
export const RES = LITE || weak() ? 1 : 2;
type Add = (key: string, w: number, h: number, draw: Draw, res?: number) => void;
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

// seeded, so the scenery doesn't change every time you load
export function seeded(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

// angles in radians, lengths in px
interface Pose { legs?: [number, number]; lift?: [number, number]; lean?: number; arm?: number; flare?: number; sink?: number; hand?: 'back' | 'up' | 'belly' | 'eye' | 'out'; /* how high each hand is, if they are out */ reach?: [number, number]; sit?: boolean; /* head tilt, negative is back */ nod?: number; /* shoulders */ shrug?: number }
export const RUN_FRAMES = 12;
const POSES: Record<string, Pose> = {
  look: { lean: 2.5, nod: 0.5 },
  laugh0: { lean: -0.5, nod: -0.42, hand: 'belly' },
  laugh1: { lean: 0.5, nod: -0.3, shrug: 2.2, hand: 'belly' },
  chuckle0: { lean: 3, nod: 0.3, hand: 'belly' },
  chuckle1: { lean: 3, nod: 0.24, shrug: 1.8, hand: 'belly' },
  wipe: { lean: 1.5, nod: 0.16, hand: 'eye' },
  idle: {}, rest: { lean: 3, sink: 1.5, hand: 'back' }, sit: { sit: true, lean: 1, sink: 9 },
  jump: { legs: [-5, 4], lift: [2, 7], lean: 2, arm: 0.9, flare: -2 }, fall: { legs: [-4, 5], lift: [4, 2], arm: 1.9, flare: 4 },
  // a long fall: his arms go round
  flail0: { legs: [-7, 4], lift: [3, 6], lean: -1, hand: 'out', reach: [-9, 6], flare: 6 }, flail1: { legs: [-3, 7], lift: [6, 2], lean: 2, hand: 'out', reach: [6, -9], flare: 4 },
  // at an edge, his arms out
  teeter0: { legs: [-3, 3], lean: 4, nod: 0.1, hand: 'out', reach: [-7, 3], flare: 2 }, teeter1: { legs: [-3, 3], lean: -2.5, nod: -0.12, hand: 'out', reach: [3, -7], flare: 1 },
  crouch: { legs: [-4, 4], lean: 3, sink: 6, flare: 5, arm: 0.6 }, skid: { legs: [5, 9], lean: -4, arm: 1.2, flare: 1 },
  glide0: { legs: [-4, -1], lift: [5, 3], arm: 2, flare: 15 }, glide1: { legs: [-3, 1], lift: [3, 5], arm: 2.1, flare: 13 },
  hang: { legs: [-3, 0], lift: [1, 3], hand: 'up', flare: 2 },
  // swinging his legs on a long flight
  hang0: { legs: [-8, -5], lift: [4, 2], lean: 0, hand: 'up', flare: 4 }, hang1: { legs: [3, 7], lift: [2, 5], lean: 2, hand: 'up', flare: 3 },
};
for (let i = 0; i < RUN_FRAMES; i++) {
  const a = (i / RUN_FRAMES) * Math.PI * 2;
  POSES[`run${i}`] = {
    legs: [Math.cos(a) * 8, -Math.cos(a) * 8], lift: [Math.max(0, Math.sin(a)) * 6, Math.max(0, -Math.sin(a)) * 6],
    lean: 3.5, sink: Math.cos(a * 2) * 1.2, arm: Math.cos(a) * 0.75, flare: 1 + Math.sin(a * 2) * 1.5,
  };
}
export const PLAYER_ART = { w: 64, h: 62, foot: 58, neck: 28 };
// the back of his cap in each pose, counted from his feet, and how his head is tilted
export function capOf(pose: string): { x: number; y: number; nod: number } {
  const { lean = 1, sink = 0, shrug = 0, nod = 0 } = POSES[pose] ?? {}, [bx, by] = [-4.5, -1];
  return { x: lean + bx * Math.cos(nod) - by * Math.sin(nod), y: sink - shrug - PLAYER_ART.neck - 1 + bx * Math.sin(nod) + by * Math.cos(nod), nod };
}

// Free the other chapters' scenery. Make sure nothing on screen still uses it!
export function dropTextures(scene: Phaser.Scene, keep: number[]): void {
  for (const key of scene.textures.getTextureKeys()) {
    const chapter = /^ch(\d)\./.exec(key)?.[1];
    if (chapter && !keep.includes(Number(chapter))) scene.textures.remove(key);
  }
}

export function makeTextures(scene: Phaser.Scene, chapter: number): void {
  const p = PALETTES[chapter]!;
  const add = (key: string, w: number, h: number, draw: Draw, res = RES) => {
    if (scene.textures.exists(key)) return; // shared ones keep the colours of whichever chapter made them first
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

  // trick floors use these too, so you can't tell them apart
  add(at('fill'), TILE + 1, TILE + 1, (c, w, h) => { c.fillStyle = p.ground; c.fillRect(0, 0, w, h); });
  for (const [name, colour] of [['top0', p.trimA], ['top1', p.trimB]] as const) {
    add(at(name), TILE + 1, TILE + 1, (c, w, h) => {
      c.fillStyle = p.ground; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.roundRect(0, 0, w, 15, [0, 0, 12, 12]); c.fill();
      c.fillStyle = colour; c.beginPath(); c.roundRect(0, 0, w, 12, [0, 0, 11, 11]); c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, w, 2);
    });
  }
  drums(add);
  hazards(add);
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
  // the same with his coat on inside out
  if (chapter > 3) for (const [name, pose] of Object.entries(POSES)) add(`player.in.${name}`, PLAYER_ART.w, PLAYER_ART.h, (c) => figure(c, pose, p, true));
  scenery(add, at, p);
  strays(add, (n) => at(`odd.${n}`), p.ground, p.trimA, p.trimB);
  if (chapter === 3) shut(add, (id) => at(`shut.${id}`), p);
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

const ink = { left: Infinity };
export const PAPER = { w: 150, h: 116, res: 5 };
const FULL = 1150;
let drawUs: (c: CanvasRenderingContext2D, balloon: boolean) => void = () => {};
export function sketch(scene: Phaser.Scene, amount: number): void {
  const t = scene.textures.get('drawing.live') as Phaser.Textures.CanvasTexture, c = t.getContext();
  c.clearRect(0, 0, PAPER.w, PAPER.h);
  const custom = CUSTOM.get('drawing.us');
  if (custom) {
    c.save(); c.beginPath(); c.rect(0, 0, PAPER.w * amount, PAPER.h); c.clip();
    c.drawImage(custom, 0, 0, PAPER.w, PAPER.h); c.restore(); t.refresh();
    return;
  }
  ink.left = amount >= 1 ? Infinity : amount * FULL;
  drawUs(c, true);
  ink.left = Infinity;
  t.refresh();
}

function drawings(add: Add, p: Palette) {
  const INK = '#3b2a4a', RED = '#d8322f', BLUE = '#3d6ea8', GOLD = '#e8a21c', GREEN = '#5f8f4a';
  const page = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = 'rgba(20,10,30,.35)'; c.fillRect(3, 4, w - 4, h - 4);
    c.fillStyle = '#fdf3dc'; c.fillRect(1, 1, w - 4, h - 4);
    c.fillStyle = '#cf4b45'; c.beginPath(); c.arc(w / 2 - 1, 5, 3, 0, 7); c.fill();
  };
  let r = seeded(23);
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
  // two halves, so that one can blow away. The second one has a blank back
  add('drawing.torn', 150, 116, (c, w, h) => {
    c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(72, 0); for (let i = 1; i <= 12; i++) c.lineTo(72 + (i % 2 ? 6 : -4), (i * h) / 12); c.lineTo(0, h); c.clip();
    page(c, w, h); crayon(c, GREEN, 3, [8, 86], [142, 86]); person(c, 42, 85, 58, INK, [[64, 62], [22, 60]]); words(c, 'me and Grandpa', 74, 104, 15); c.restore();
  });
  for (const [id, front] of [['drawing.torn.off', true], ['drawing.torn.back', false]] as const) add(id, 150, 116, (c, w, h) => {
    c.save(); c.beginPath(); c.moveTo(w, 0); c.lineTo(73, 0); for (let i = 1; i <= 12; i++) c.lineTo(73 + (i % 2 ? 6 : -4), (i * h) / 12); c.lineTo(w, h); c.clip();
    page(c, w, h);
    if (front) { crayon(c, GREEN, 3, [8, 86], [142, 86]); person(c, 110, 85, 35, RED, [[90, 66], [124, 64]]); words(c, 'me and Grandpa', 74, 104, 15); }
    else { c.fillStyle = '#efe2c6'; c.fillRect(0, 1, w - 3, h - 4); }
    c.restore();
  });
  add('drawing.outline', 150, 116, (c, w, h) => {
    page(c, w, h);
    crayon(c, GREEN, 3, [8, 86], [60, 84], [140, 87]);
    c.globalAlpha = 0.22; c.strokeStyle = INK; c.lineWidth = 1.2; c.setLineDash([3, 3]);
    c.beginPath(); c.arc(56, 37, 8, 0, 7); c.moveTo(56, 45); c.lineTo(70, 73); c.lineTo(42, 73); c.lineTo(56, 45); c.moveTo(51, 73); c.lineTo(50, 85); c.moveTo(61, 73); c.lineTo(62, 85); c.stroke();
    c.setLineDash([]); c.globalAlpha = 0.1; c.fillStyle = '#8a7a6a'; c.beginPath(); c.ellipse(56, 58, 24, 30, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    person(c, 97, 85, 35, RED, [[78, 62], [112, 62]]);
    words(c, 'me and', 74, 104, 15);
  });
  add('drawing.new', 150, 116, (c, w, h) => {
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

// Circus drums, as wide and high as the blocks they lie on. The skin is all you have to go by.
function drums(add: Add) {
  const drum = (key: string, body: string, rim: string, skin: string, marks: (c: CanvasRenderingContext2D) => void) => add(`drum.${key}`, 90, 30, (c) => {
    c.save(); c.beginPath(); c.roundRect(3, 4, 84, 26, [2, 2, 7, 7]); c.clip();
    c.fillStyle = body; c.fillRect(0, 0, 90, 30); marks(c);
    const g = c.createLinearGradient(0, 0, 90, 0); g.addColorStop(0, 'rgba(30,12,40,.4)'); g.addColorStop(0.3, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(30,12,40,.45)');
    c.fillStyle = g; c.fillRect(0, 0, 90, 30); c.restore();
    c.fillStyle = rim; c.fillRect(1, 5, 88, 4.5); c.fillRect(2, 26, 86, 4);
    c.fillStyle = skin; c.beginPath(); c.roundRect(1, 0, 88, 6, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(6, 1, 78, 1.4);
  });
  drum('stripes', '#fff3dc', '#e0a83f', '#fbe6c2', (c) => { c.fillStyle = '#d8433f'; for (let x = 0; x < 90; x += 20) { c.beginPath(); c.moveTo(x, 8); c.lineTo(x + 10, 8); c.lineTo(x + 16, 28); c.lineTo(x + 6, 28); c.fill(); } });
  drum('stars', '#2f4f8f', '#e0a83f', '#fbe6c2', (c) => {
    c.fillStyle = '#ffe08a';
    for (const x of [15, 35, 55, 75]) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 3 : 7; c.lineTo(x + Math.cos(a) * r, 18 + Math.sin(a) * r); } c.fill(); }
  });
  // worn off. It could have been either
  drum('blank', '#9a9aa2', '#777883', '#c6c6cc', (c) => { c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = 3; for (const x of [18, 40, 63]) { c.beginPath(); c.moveTo(x, 11); c.lineTo(x + 4, 24); c.stroke(); } });
}

// What knocks him over.
function hazards(add: Add) {
  const spikes = (c: CanvasRenderingContext2D, y: number, up: number) => {
    // no two quite straight, he and Wren put them in
    for (const [x, lean] of [[5, -1.5], [12, 1], [19, -0.5], [26, 1.6]] as const) {
      c.fillStyle = '#cfd3dd'; c.beginPath(); c.moveTo(x - 1.7, y); c.lineTo(x + lean, y - 14 * up); c.lineTo(x + 1.7, y); c.fill();
      c.fillStyle = 'rgba(30,12,40,.35)'; c.beginPath(); c.moveTo(x + 0.4, y); c.lineTo(x + lean, y - 14 * up); c.lineTo(x + 1.7, y); c.fill();
    }
  };
  add('nails', 30, 16, (c) => spikes(c, 16, 1));
  add('nails.board', 30, 24, (c) => {
    c.fillStyle = '#7a4f35'; c.fillRect(0, 0, 30, 9); c.fillStyle = 'rgba(255,240,210,.2)'; c.fillRect(0, 0, 30, 2);
    c.strokeStyle = 'rgba(30,12,40,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(3, 5.5); c.lineTo(20, 5); c.moveTo(29.5, 0); c.lineTo(29.5, 9); c.stroke();
    spikes(c, 8.5, -1);
  });
  add('mallet', 62, 40, (c) => {
    c.fillStyle = '#a5642f'; c.beginPath(); c.roundRect(3, 2, 56, 36, 6); c.fill();
    c.fillStyle = 'rgba(255,240,210,.22)'; c.fillRect(8, 5, 46, 5);
    c.fillStyle = '#e0a83f'; c.fillRect(10, 2, 5, 36); c.fillRect(47, 2, 5, 36);
    c.fillStyle = '#cf4b45'; c.beginPath(); c.roundRect(0, 4, 7, 32, 3); c.roundRect(55, 4, 7, 32, 3); c.fill();
  });
  add('pendulum', 40, 40, (c) => {
    c.fillStyle = '#e0a83f'; c.beginPath(); c.arc(20, 20, 18, 0, 7); c.fill();
    c.strokeStyle = '#8a5f22'; c.lineWidth = 2; c.beginPath(); c.arc(20, 20, 13, 0, 7); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(13, 12, 3, 6, 0.8, 0, 7); c.fill();
  });
  add('cork', 16, 14, (c) => { c.fillStyle = '#d6a36a'; c.beginPath(); c.roundRect(1, 1, 14, 12, 4); c.fill(); c.fillStyle = 'rgba(60,25,20,.35)'; for (const [x, y] of [[5, 5], [10, 8], [7, 10]] as const) c.fillRect(x, y, 2, 1.5); });
  // The clock off the fairground tower, with its numbers all down one side. It is the same clock as on the wall in the last scene.
  // On a first story it is just a badly made clock
  add('roller', 300, 300, (c) => {
    const disc = (colour: string, r: number) => { c.fillStyle = colour; c.beginPath(); c.arc(150, 150, r, 0, 7); c.fill(); };
    disc('#33213d', 147); disc('#c98b4d', 140); disc('#33213d', 128); disc('#fff6e4', 122);
    c.fillStyle = '#33213d'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; c.beginPath(); c.arc(150 + Math.cos(a) * 134, 150 + Math.sin(a) * 134, 3.2, 0, 7); c.fill(); }
    c.save(); c.beginPath(); c.arc(150, 150, 122, 0, 7); c.clip(); c.fillStyle = 'rgba(90,50,40,.09)'; c.beginPath(); c.arc(128, 128, 142, 0, 7); c.rect(300, 0, -300, 300); c.fill('evenodd'); c.restore();
    // somebody began at the top, took care, and ran out of room
    c.fillStyle = '#3a2b3b'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const at = [[0.02, 98, 40], [0.36, 97, 37], [0.68, 99, 38], [0.98, 94, 36], [1.27, 99, 35], [1.53, 93, 34], [1.79, 99, 33], [2.03, 91, 31], [2.27, 98, 31], [2.52, 90, 28], [2.76, 99, 27], [2.98, 80, 25]] as const;
    at.forEach(([a, r, size], n) => { c.save(); c.translate(150 + Math.sin(a) * r, 150 - Math.cos(a) * r); c.rotate(Math.sin(n * 2.7) * 0.2); c.font = `${size}px "Gochi Hand", cursive`; c.fillText(String(n || 12), 0, 0); c.restore(); });
  });
  add('roller.hour', 24, 150, (c) => { c.fillStyle = '#3a2b3b'; c.beginPath(); c.roundRect(7, 18, 10, 70, 5); c.fill(); c.beginPath(); c.arc(12, 75, 11, 0, 7); c.fill(); });
  add('roller.minute', 24, 200, (c) => { c.fillStyle = '#3a2b3b'; c.beginPath(); c.roundRect(8.5, 6, 7, 106, 4); c.fill(); c.fillStyle = '#b1423f'; c.beginPath(); c.arc(12, 100, 6, 0, 7); c.fill(); });
}

// The fair, shut for the winter. Everything is covered up, tied down or folded away.
function shut(add: Add, name: (id: Shut) => string, p: Palette) {
  const cloth = '#5f6f88', fold = '#4c5b74', pale = '#8d9aac', { near: dark, mid } = p;
  const shape = (c: CanvasRenderingContext2D, colour: string, ...q: number[]) => { c.fillStyle = colour; c.beginPath(); c.moveTo(q[0]!, q[1]!); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i]!, q[i + 1]!); c.closePath(); c.fill(); };
  const line = (c: CanvasRenderingContext2D, colour: string, size: number, ...q: number[]) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); c.moveTo(q[0]!, q[1]!); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i]!, q[i + 1]!); c.stroke(); };
  const disc = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const board = (c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, turn: number) => { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = '#c9c2b4'; c.fillRect(-w / 2, -10, w, 20); c.fillStyle = p.ground; c.font = '13px Rye, serif'; c.textAlign = 'center'; c.fillText(text, 0, 5, w - 8); c.restore(); };
  // a roundabout under a sheet. One horse's legs stick out
  add(name('carousel'), 300, 210, (c) => {
    line(c, dark, 4, 150, 4, 150, 40); shape(c, dark, 150, 4, 178, 11, 150, 19);
    for (const x of [96, 112]) line(c, pale, 5, x, 180, x - 5, 207);
    c.fillStyle = cloth; c.beginPath(); c.moveTo(150, 26); c.quadraticCurveTo(176, 62, 276, 84); c.lineTo(268, 190); c.quadraticCurveTo(246, 200, 226, 188); c.quadraticCurveTo(196, 202, 170, 190); c.quadraticCurveTo(140, 200, 120, 184); c.quadraticCurveTo(76, 202, 32, 190); c.lineTo(24, 84); c.quadraticCurveTo(124, 62, 150, 26); c.fill();
    for (const [x, by] of [[62, 74], [106, 88], [150, 90], [196, 88], [238, 74]] as const) { c.strokeStyle = fold; c.lineWidth = 5; c.beginPath(); c.moveTo(150 + (x - 150) * 0.12, 40); c.quadraticCurveTo(150 + (x - 150) * 0.75, by - 8, x, 186); c.stroke(); }
    c.strokeStyle = dark; c.lineWidth = 2.5; c.beginPath(); c.moveTo(26, 118); c.quadraticCurveTo(150, 140, 274, 118); c.moveTo(29, 156); c.quadraticCurveTo(150, 178, 271, 156); c.stroke();
    line(c, dark, 2, 28, 156, 6, 208); line(c, dark, 2, 272, 156, 294, 208);
  });
  add(name('booth'), 110, 170, (c) => {
    shape(c, dark, 14, 50, 96, 50, 96, 170, 14, 170); shape(c, mid, 4, 52, 55, 14, 106, 52);
    shape(c, p.ground, 28, 66, 82, 66, 82, 112, 28, 112); line(c, mid, 9, 24, 74, 86, 92); line(c, mid, 9, 24, 104, 86, 86);
    for (let x = 24; x < 96; x += 14) line(c, 'rgba(0,0,0,.18)', 2, x, 118, x, 170);
    board(c, 'CLOSED', 55, 134, 66, -0.07);
  });
  // the awning is rolled up and tied, the counter is boarded
  add(name('stall'), 230, 150, (c) => {
    for (const x of [22, 208]) line(c, dark, 7, x, 24, x, 150);
    c.fillStyle = cloth; c.beginPath(); c.roundRect(10, 14, 210, 20, 10); c.fill(); for (let x = 34; x < 214; x += 40) line(c, dark, 3, x, 12, x + 3, 36);
    shape(c, dark, 14, 92, 216, 92, 216, 150, 14, 150); for (let y = 104; y < 150; y += 13) line(c, 'rgba(255,255,255,.05)', 2, 18, y, 212, y);
    line(c, mid, 2, 70, 36, 70, 58); line(c, mid, 2, 150, 36, 150, 50); disc(c, pale, 150, 58, 8);
    board(c, 'BACK SOON', 112, 120, 92, 0.05);
  });
  add(name('wagon'), 240, 170, (c) => {
    c.fillStyle = dark; c.beginPath(); c.moveTo(16, 40); c.quadraticCurveTo(110, 6, 204, 40); c.lineTo(198, 132); c.lineTo(22, 132); c.fill();
    c.fillStyle = mid; c.beginPath(); c.moveTo(8, 44); c.quadraticCurveTo(110, 4, 212, 44); c.lineTo(210, 34); c.quadraticCurveTo(110, -8, 10, 34); c.fill();
    shape(c, p.ground, 44, 60, 84, 60, 84, 96, 44, 96); line(c, mid, 3, 64, 60, 64, 96); line(c, mid, 3, 44, 78, 84, 78); shape(c, p.ground, 136, 58, 172, 58, 172, 130, 136, 130); disc(c, pale, 143, 96, 2.5);
    for (const x of [58, 166]) { c.strokeStyle = mid; c.lineWidth = 6; c.beginPath(); c.arc(x, 144, 22, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { const a = i * 0.785; line(c, mid, 3, x - Math.cos(a) * 20, 144 - Math.sin(a) * 20, x + Math.cos(a) * 20, 144 + Math.sin(a) * 20); } disc(c, dark, x, 144, 5); }
    line(c, dark, 5, 200, 132, 236, 166);
  });
  // a stuffed bear that nobody won
  add(name('crates'), 130, 110, (c) => {
    for (const [x, y, w, h] of [[8, 60, 54, 50], [64, 66, 58, 44], [18, 18, 46, 42]] as const) { c.fillStyle = dark; c.fillRect(x, y, w, h); c.strokeStyle = mid; c.lineWidth = 4; c.strokeRect(x + 3, y + 3, w - 6, h - 6); line(c, mid, 4, x + 4, y + h - 4, x + w - 4, y + 4); }
    disc(c, '#7c6a63', 92, 52, 14); disc(c, '#7c6a63', 95, 32, 10); disc(c, '#7c6a63', 87, 23, 4.5); disc(c, '#7c6a63', 103, 24, 4.5); disc(c, '#a08c80', 97, 35, 4.5); disc(c, dark, 93, 30, 1.4); disc(c, dark, 100, 30, 1.4); line(c, '#7c6a63', 7, 86, 62, 80, 66); line(c, '#7c6a63', 7, 99, 62, 108, 65);
  });
  // bunting that has come down at one end
  add(name('posts'), 200, 130, (c) => {
    line(c, dark, 5, 20, 130, 22, 14); line(c, dark, 5, 178, 130, 170, 26);
    c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.moveTo(22, 18); c.bezierCurveTo(60, 60, 96, 116, 150, 127); c.stroke();
    for (const [x, y] of [[40, 38], [60, 61], [80, 83], [101, 102]] as const) shape(c, x % 40 ? cloth : pale, x - 6, y - 7, x + 8, y + 7, x - 3, y + 16);
  });
  // half finished. The head never got put on
  // you cannot tell which kind it was
  add(name('drum'), 110, 56, (c) => {
    shape(c, dark, 14, 30, 96, 30, 94, 56, 16, 56);
    c.fillStyle = cloth; c.beginPath(); c.moveTo(8, 26); c.quadraticCurveTo(55, 12, 102, 26); c.lineTo(105, 46); c.quadraticCurveTo(90, 52, 78, 44); c.quadraticCurveTo(60, 54, 44, 45); c.quadraticCurveTo(24, 54, 5, 46); c.fill();
    line(c, fold, 3, 30, 24, 26, 44); line(c, fold, 3, 62, 22, 62, 45); line(c, fold, 3, 86, 25, 90, 44); line(c, dark, 2.5, 7, 36, 103, 36);
    c.fillStyle = '#d5dce5'; c.beginPath(); c.ellipse(52, 18, 34, 5, 0, 0, 7); c.fill();
  });
  add(name('snowman'), 100, 90, (c) => {
    disc(c, '#c3ccd8', 40, 64, 26); disc(c, '#d5dce5', 38, 61, 23); disc(c, '#c3ccd8', 42, 29, 18); disc(c, '#d5dce5', 40, 27, 15.5);
    disc(c, '#c3ccd8', 83, 78, 12); disc(c, '#d5dce5', 82, 76, 10); for (const y of [23, 32]) disc(c, dark, 45, y, 1.8);
    line(c, dark, 2.5, 25, 30, 6, 18); line(c, dark, 2.5, 12, 22, 9, 12); line(c, dark, 2.5, 58, 32, 72, 48);
  });
}

export const ODD = { w: 80, h: 100 };
function strays(add: Add, name: (item: Item) => string, dark: string, pale: string, warm: string) {
  const draw = (item: Item, path: (c: CanvasRenderingContext2D) => void) => add(name(item), ODD.w, ODD.h, (c) => { c.strokeStyle = dark; c.fillStyle = dark; path(c); });
  const box = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number, r = 2) => { c.fillStyle = colour; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const line = (c: CanvasRenderingContext2D, colour: string, size: number, ...p: number[]) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.stroke(); };
  draw('cup', (c) => { c.strokeStyle = pale; c.lineWidth = 4; c.beginPath(); c.arc(54, 84, 7, -1.4, 1.4); c.stroke(); box(c, pale, 27, 73, 28, 24, 6); box(c, warm, 27, 80, 28, 4, 0); });
  draw('kettle', (c) => { line(c, dark, 7, 54, 78, 69, 64); box(c, dark, 20, 58, 38, 40, 14); c.strokeStyle = dark; c.lineWidth = 5; c.beginPath(); c.arc(39, 58, 15, Math.PI, 0); c.stroke(); box(c, warm, 35, 51, 8, 8, 4); box(c, pale, 26, 66, 4, 20, 2); });
  draw('toaster', (c) => {
    box(c, '#c08a4e', 25, 56, 13, 16, 3); box(c, '#c08a4e', 42, 58, 13, 14, 3);
    box(c, pale, 14, 66, 52, 32, 9); box(c, dark, 20, 66, 40, 3, 1); box(c, dark, 62, 76, 8, 5, 2);
    c.strokeStyle = '#e0a83a'; c.lineWidth = 1.8; c.setLineDash([2.5, 2]); c.beginPath(); c.moveTo(33, 60); c.quadraticCurveTo(20, 58, 21, 80); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#e0a83a'; c.beginPath(); c.arc(21, 86, 6.5, 0, 7); c.fill(); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(21, 86, 4.6, 0, 7); c.fill(); line(c, '#33213d', 1.2, 21, 86, 21, 83, 21, 86, 23.6, 87);
  });
  draw('slippers', (c) => { for (const x of [8, 42]) { box(c, dark, x, 94, 31, 4, 2); c.fillStyle = warm; c.beginPath(); c.moveTo(x + 9, 95); c.quadraticCurveTo(x + 12, 80, x + 22, 82); c.quadraticCurveTo(x + 32, 86, x + 31, 95); c.fill(); c.fillStyle = pale; c.beginPath(); c.arc(x + 14, 84, 4, 0, 7); c.fill(); } });
  draw('phone', (c) => { c.fillStyle = warm; c.beginPath(); c.moveTo(24, 74); c.lineTo(56, 74); c.lineTo(66, 98); c.lineTo(14, 98); c.fill(); c.fillStyle = pale; c.beginPath(); c.arc(40, 86, 8, 0, 7); c.fill(); c.fillStyle = dark; c.beginPath(); c.arc(40, 86, 3, 0, 7); c.fill(); line(c, dark, 7, 16, 72, 20, 65, 60, 65, 64, 72); });
  draw('clock', (c) => {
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
export const PAIR = { w: 150, h: 134, foot: 130, old: 96, kid: 44, apart: 52 };
export const HOPS = 6;
// where he stands in the drawing of the two of them today, and how tall it is up to the ground
export const NOW = { w: 150, h: 134, foot: 130, tomas: 54 };
export const BIGTOP = { w: 340, h: 290 };
export const CALENDAR = { w: 50, h: 56 };
export const WINDOW = { x: 292, y: 72, w: 370, h: 262 };
function people(add: Add) {
  const WREN = '#6d2433', TOMAS = '#2b1c39', INK = '#1f1429', RIM = 'rgba(255,226,170,.8)';
  const grown = (c: CanvasRenderingContext2D, phase: number | null, coat: string, cap: boolean, reach = false, over = false) => {
    const x = 34, lean = cap ? 3 : over ? 11 : reach ? 5 : 1.5, bob = phase === null ? 0 : Math.abs(Math.sin(phase)) * 1.6;
    c.strokeStyle = INK; c.lineWidth = 6;
    for (const k of [0, Math.PI]) {
      const swing = phase === null ? (k ? -4 : 4) : Math.sin(phase + k) * 12, lift = phase === null ? 0 : Math.max(0, Math.cos(phase + k)) * 5;
      c.beginPath(); c.moveTo(x, 74 - bob); c.quadraticCurveTo(x + swing * 0.4 + 2, 90, x + swing, TALL.foot - 2 - lift); c.lineTo(x + swing + 5, TALL.foot - 2 - lift); c.stroke();
    }
    const shape = (path: () => void, fill: string) => { c.beginPath(); path(); c.strokeStyle = RIM; c.lineWidth = 2.4; c.stroke(); c.fillStyle = fill; c.fill(); };
    const top = (over ? 41 : 36) - bob;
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
  // looking down after him
  add('tall.lean', TALL.w, TALL.h, (c) => grown(c, null, WREN, false, false, true));
  add('tall.reach', TALL.w, TALL.h, (c) => grown(c, null, WREN, false, true));
  add('kid', 60, 130, (c, _w, h) => {
    c.strokeStyle = INK; c.lineWidth = 4; for (const x of [26, 33]) { c.beginPath(); c.moveTo(x, h - 16); c.lineTo(x, h - 4); c.stroke(); }
    c.fillStyle = '#e5383b'; c.beginPath(); c.moveTo(26, h - 36); c.lineTo(33, h - 36); c.lineTo(41, h - 13); c.lineTo(18, h - 13); c.fill();
    c.strokeStyle = '#e5383b'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(31, h - 32); c.lineTo(42, h - 40); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(29.5, h - 43, 7, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,240,215,.9)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(42, h - 40); c.quadraticCurveTo(48, h - 62, 44, h - 82); c.stroke();
    c.fillStyle = '#e5383b'; c.beginPath(); c.ellipse(44, h - 100, 13, 16, 0, 0, 7); c.fill();
  });
  // They look at each other. ahead: this one (he, if it is both) looks where they are going instead, still holding on behind.
  // free: not holding on, because he is in the air (fly) or they are apart
  const WHITE: { side: string; lip: string; temple?: string } = { side: '#f4efe8', lip: '#f4efe8' }, GREYING = { side: '#6f6a73', lip: '#7d7780', temple: '#d8d3d2' };
  const pair = (c: CanvasRenderingContext2D, phase: number | null, hop: number, who: 'both' | 'old' | 'kid' = 'both', ahead = false, free?: 'walk' | 'fly', hair = WHITE) => {
    const turned = (middle: number, draw: () => void) => { c.save(); if (ahead) { c.translate(middle * 2, 0); c.scale(-1, 1); } draw(); c.restore(); };
    const step = (k: number, size: number) => (phase === null ? [0, 0] : [Math.sin(phase + k) * size, Math.max(0, Math.cos(phase + k)) * size * 0.4]) as [number, number];
    const fly = free === 'fly', [a, b, d, e] = [fly ? [-7, 9] as [number, number] : step(0, 10), fly ? [5, 14] as [number, number] : step(Math.PI, 10), step(1, 6), step(1 + Math.PI, 6)], up = hop, hand = hop * 0.6;
    const line = (pts: number[][], w: number, fill: string) => ({ w, fill, path: () => { c.moveTo(pts[0]![0]!, pts[0]![1]!); for (const q of pts.slice(1)) c.lineTo(q[0]!, q[1]!); } });
    const area = (path: () => void, fill: string) => ({ w: 0, fill, path });
    const RED = '#e5383b', HAIR = '#3b2530', SKIN = '#e2bfa2';
    const old = [
      ...([[90, a], [102, b]] as const).flatMap(([x, [mx, my]]) => { const out = ahead || (phase === null && x > 95) ? 6 : -6; return [line([[x, 98], [x + mx, 126 - my]], 7.5, INK), line([[x + mx + out, 127 - my], [x + mx, 127 - my]], 6, INK)]; }),
      line(fly ? [[105, 53], [119, 52], [131, 45]] : [[105, 53], [112, 66], [112, 80]], 8, TOMAS), area(() => c.arc(fly ? 134 : 112, fly ? 43 : 84, 3.4, 0, 7), SKIN),
      area(() => { c.moveTo(87, 46); c.quadraticCurveTo(96, 42, 105, 46); c.quadraticCurveTo(110, 50, 110, 62); c.lineTo(fly ? 124 : 114, fly ? 96 : 102); c.quadraticCurveTo(96, 108, fly ? 68 : 78, fly ? 96 : 102); c.lineTo(82, 62); c.quadraticCurveTo(82, 50, 87, 46); }, TOMAS),
      ...(free ? [area(() => c.arc(fly ? 58 : 79, fly ? 43 : 84, 3.4, 0, 7), SKIN)] : []),
      line(fly ? [[87, 53], [73, 52], [61, 45]] : free ? [[87, 53], [80, 66], [79, 80]] : [[87, 53], [76, 69 - hand * 0.5], [64, 82 - hand]], 8, TOMAS),
      area(() => c.ellipse(96, 32, 9, 10.5, 0, 0, 7), SKIN),
    ], kid = [
      ...([[40, d], [48, e]] as const).flatMap(([x, [mx, my]]) => [line([[x, 112 - up], [x + mx, 126 - my - up]], 4.5, INK), line([[x + mx - 3, 127 - my - up], [x + mx, 127 - my - up]], 4.5, INK)]),
      line([[41, 95 - up], [33, 90 - up], [29, 82 - up]], 4.8, RED), line(free ? [[47, 95], [53, 100], [56, 107]] : [[47, 95 - up], [54, 91 - up * 0.8], [60, 85 - hand]], 4.8, RED),
      area(() => { c.moveTo(40, 91 - up); c.lineTo(48, 91 - up); c.quadraticCurveTo(52, 102 - up, 57, 114 - up); c.quadraticCurveTo(44, 118 - up, 31, 114 - up); c.quadraticCurveTo(36, 102 - up, 40, 91 - up); }, RED),
      area(() => c.arc(44, 81 - up, 8.6, 0, 7), HAIR), area(() => c.arc(29, 80 - up, 2.3, 0, 7), SKIN), area(() => (free ? c.arc(57, 109, 2.6, 0, 7) : c.arc(62, 84 - hand, 3.6, 0, 7)), SKIN),
    ], parts = [...(who === 'kid' ? [] : old), ...(who === 'old' ? [] : kid)];
    for (const rim of [true, false]) for (const { w, fill, path } of parts) {
      c.beginPath(); path();
      if (w || rim) { c.strokeStyle = rim ? RIM : fill; c.lineWidth = w + (rim ? 2.6 : 0); c.stroke(); }
      if (!w) { c.fillStyle = rim ? RIM : fill; c.fill(); }
    }
    if (who !== 'old') (who === 'both' ? (_: number, draw: () => void) => draw() : turned)(44, () => {
      c.fillStyle = SKIN; c.beginPath(); c.ellipse(47.5, 82 - up, 5.2, 6, 0, 0, 7); c.fill();
      c.fillStyle = HAIR; c.beginPath(); c.arc(43.5, 77.5 - up, 7.4, 3, 6.3); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(50, 81 - up, 1.1, 0, 7); c.fill();
    });
    if (who === 'kid') {
      c.strokeStyle = 'rgba(255,240,215,.95)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(29, 80 - up); c.quadraticCurveTo(21, 62 - up, 24, 42 - up); c.stroke();
      c.beginPath(); c.ellipse(24, 26 - up * 0.6, 12, 15, 0, 0, 7); c.strokeStyle = RIM; c.lineWidth = 2.6; c.stroke(); c.fillStyle = RED; c.fill();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(19.5, 20 - up * 0.6, 2.5, 4.6, 0.4, 0, 7); c.fill();
    }
    if (who === 'kid') return;
    turned(96, () => {
      c.fillStyle = hair.side; c.beginPath(); c.ellipse(103, 33, 3.4, 6.5, 0, 0, 7); c.fill(); if (hair.temple) { c.fillStyle = hair.temple; c.beginPath(); c.ellipse(101.4, 34.5, 1.5, 4.4, 0, 0, 7); c.fill(); } c.fillStyle = hair.lip; c.beginPath(); c.ellipse(90.5, 37.5, 5, 2.6, -0.15, 0, 7); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(91, 31.5, 1.1, 0, 7); c.fill();
      c.fillStyle = '#cf4b45'; c.beginPath(); c.moveTo(86, 27); c.quadraticCurveTo(88, 17, 97, 18); c.quadraticCurveTo(107, 19, 106, 27); c.fill(); c.beginPath(); c.roundRect(79, 25.5, 15, 3.4, 1.7); c.fill();
      c.strokeStyle = RED; c.lineWidth = 5; c.beginPath(); c.moveTo(89, 45.5); c.quadraticCurveTo(96, 48.5, 104, 45); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(93, 47); c.lineTo(91, 56); c.stroke();
    });
  };
  // The two of them as they are today, with the faces from his room and the coat the figure with the lantern wears.
  // Wren is ahead and leads him by the hand, as he once led Wren.
  type Now = 'sit' | 'take' | 'rise' | number | null;
  const now = (c: CanvasRenderingContext2D, how: Now) => {
    const phase = typeof how === 'number' ? how : null, seated = how === 'sit' || how === 'take', rise = how === 'rise', held = how !== 'sit';
    const step = (k: number, size: number) => (phase === null ? [0, 0] : [Math.sin(phase + k) * size, Math.max(0, Math.cos(phase + k)) * size * 0.4]) as [number, number];
    const line = (pts: number[][], w: number, fill: string) => ({ w, fill, path: () => { c.moveTo(pts[0]![0]!, pts[0]![1]!); for (const q of pts.slice(1)) c.lineTo(q[0]!, q[1]!); } });
    const area = (path: () => void, fill: string) => ({ w: 0, fill, path });
    // Wren's head is the one from his room (home.wren.look), only smaller. It is turned to him until they walk
    const at = (x: number, y: number): [number, number] => [109 + (phase === null ? -1 : 1) * (x - 48) * 0.53, 32 + (y - 44) * 0.5];
    const bend = (...p: [number, number, number, number]) => c.quadraticCurveTo(...at(p[0], p[1]), ...at(p[2], p[3]));
    const back = () => { c.moveTo(...at(56, 20)); bend(28, 10, 18, 36); bend(12, 62, 24, 74); bend(40, 72, 40, 50); };
    const front = () => { c.moveTo(...at(63, 30)); bend(56, 15, 36, 18); bend(17, 24, 20, 52); bend(22, 66, 32, 68); bend(38, 54, 36, 41); bend(50, 40, 63, 30); };
    const SKIN = '#e2bfa2', HERS = '#dcae8d', JEANS = '#34455f', hand = held ? [86, 82] : [92, 76];
    // his hips and his shoulders
    const [hx, hy, sx, sy] = seated ? [44, 96, 47, 58] : rise ? [44, 88, 57, 51] : [54, 92, 55, 46], legs = seated ? [[[hx, 101], [68, 101], [67, 126]], [[hx, 103], [63, 103], [61, 126]]] : rise ? [[[hx, 92], [64, 105], [60, 126]], [[hx, 94], [58, 107], [54, 126]]]
      : ([[49, step(0, 9)], [60, step(Math.PI, 9)]] as const).map(([x, [mx, my]]) => [[x, 98], [x + mx, 126 - my]]);
    const parts = [
      ...legs.flatMap((l) => { const [fx, fy] = l.at(-1)!; return [line(l, 7.5, INK), line([[fx!, fy! + 1], [fx! + 6, fy! + 1]], 6, INK)]; }),
      area(() => { c.moveTo(sx - 9, sy); c.quadraticCurveTo(sx, sy - 4, sx + 9, sy); c.quadraticCurveTo(sx + 14, sy + 6, sx + 13, sy + 18); c.lineTo(hx + (seated ? 15 : 17), hy + 9); c.quadraticCurveTo(hx, hy + 14, hx - (seated ? 12 : 17), hy + 9); c.lineTo(sx - 14, sy + 16); c.quadraticCurveTo(sx - 14, sy + 5, sx - 9, sy); }, TOMAS),
      line(held ? [[sx + 7, sy + 8], [(sx + 90) / 2, sy * 0.45 + 47], [hand[0]! - 2, hand[1]!]] : [[sx + 4, sy + 8], [sx + 8, sy + 24], [sx + 17, sy + 33]], 8, TOMAS), ...(held ? [] : [area(() => c.arc(sx + 20, sy + 35, 3.6, 0, 7), SKIN)]),
      area(() => c.ellipse(sx + (rise ? 4 : 1), sy - 13, 9, 10.5, 0, 0, 7), SKIN),
      ...([[104, step(0.6, 10)], [114, step(0.6 + Math.PI, 10)]] as const).flatMap(([x, [mx, my]]) => { const out = phase === null ? -6 : 6; return [line([[x, 96], [x + mx, 126 - my]], 7, JEANS), line([[x + mx + out, 127 - my], [x + mx, 127 - my]], 6, INK)]; }),
      line([[118, 53], [125, 65], [131, 74]], 7.5, WREN), area(() => c.arc(133, 76, 3.4, 0, 7), HERS),
      area(() => { c.moveTo(101, 46); c.quadraticCurveTo(109, 42, 117, 46); c.quadraticCurveTo(122, 50, 121, 62); c.lineTo(124, 97); c.quadraticCurveTo(109, 102, 95, 97); c.lineTo(97, 62); c.quadraticCurveTo(96, 50, 101, 46); }, WREN),
      line([[101, 53], [94, 68], [hand[0]! + 3, hand[1]!]], 7.5, WREN), area(() => c.arc(hand[0]!, hand[1]!, 3.8, 0, 7), HERS),
      area(back, '#33202b'), area(() => c.ellipse(109, 32, 9, 10.5, 0, 0, 7), HERS), area(() => { const [x, y] = at(65, 47.5); c.ellipse(x, y, 2.3, 1.9, 0, 0, 7); }, HERS), area(front, '#3b2530'),
    ];
    for (const rim of [true, false]) for (const { w, fill, path } of parts) {
      c.beginPath(); path();
      if (w || rim) { c.strokeStyle = rim ? RIM : fill; c.lineWidth = w + (rim ? 2.6 : 0); c.stroke(); }
      if (!w) { c.fillStyle = rim ? RIM : fill; c.fill(); }
    }
    c.save(); c.translate(sx + (rise ? 4 : 1), sy - 13); if (seated) c.rotate(-0.12);
    c.fillStyle = '#f4efe8'; c.beginPath(); c.ellipse(-7, 1, 3.4, 6.5, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(5.5, 5.5, 5, 2.6, 0.15, 0, 7); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(5, -0.5, 1.1, 0, 7); c.fill();
    c.fillStyle = '#cf4b45'; c.beginPath(); c.moveTo(10, -5); c.quadraticCurveTo(8, -15, -1, -14); c.quadraticCurveTo(-11, -13, -10, -5); c.fill(); c.beginPath(); c.roundRect(2, -6.5, 15, 3.4, 1.7); c.fill();
    c.restore();
    c.strokeStyle = '#e5383b'; c.lineWidth = 5; c.beginPath(); c.moveTo(sx - 7, sy - 0.5); c.quadraticCurveTo(sx, sy + 2.5, sx + 8, sy - 0.5); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(...at(56.5, 44), 1.15, 0, 7); c.fill();
    c.strokeStyle = '#a9645c'; c.lineWidth = 1; c.beginPath(); c.moveTo(...at(52.5, 54)); bend(56.5, 57.5, 61, 53.5); c.stroke();
    c.strokeStyle = '#e5383b'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(102, 45.5); c.quadraticCurveTo(109, 48.5, 116, 45.5); c.stroke();
  };
  for (const how of ['sit', 'take', 'rise'] as const) add(`now.${how}`, 150, 134, (c) => now(c, how));
  add('now.stand', 150, 134, (c) => now(c, null));
  for (let i = 0; i < WALK_FRAMES; i++) add(`now.walk${i}`, 150, 134, (c) => now(c, (i / WALK_FRAMES) * Math.PI * 2));
  // the two tents of the credits: striped, with a way in that is lit from the inside
  add('bigtop', BIGTOP.w, BIGTOP.h, (c, w, h) => {
    const m = w / 2, eaves = 158;
    c.strokeStyle = '#33213d'; c.lineWidth = 5; c.beginPath(); c.moveTo(m, 40); c.lineTo(m, 8); c.stroke(); c.fillStyle = '#e5383b'; c.beginPath(); c.moveTo(m + 2, 8); c.lineTo(m + 34, 17); c.lineTo(m + 2, 27); c.fill();
    const stripes = (path: () => void, n: number, top: number, spread: number) => { c.save(); c.beginPath(); path(); c.clip(); for (let i = 0; i < n; i++) { const a = (i / n - 0.5) * 2, b = ((i + 1) / n - 0.5) * 2; c.fillStyle = i % 2 ? '#fbe6c2' : '#c8453f'; c.beginPath(); c.moveTo(m + a * spread, top); c.lineTo(m + b * spread, top); c.lineTo(m + b * m, h); c.lineTo(m + a * m, h); c.fill(); } c.restore(); };
    stripes(() => c.rect(38, eaves - 6, w - 76, h), 16, eaves, m - 12);
    c.fillStyle = 'rgba(45,20,55,.28)'; c.fillRect(38, eaves, w - 76, h - eaves);
    stripes(() => { c.moveTo(m, 34); c.quadraticCurveTo(m + 46, 118, w - 14, eaves); c.lineTo(14, eaves); c.quadraticCurveTo(m - 46, 118, m, 34); }, 16, 34, 6);
    for (let i = 0; i < 16; i++) { const x = 14 + ((i + 0.5) * (w - 28)) / 16; c.fillStyle = i % 2 ? '#c8453f' : '#fbe6c2'; c.beginPath(); c.arc(x, eaves, (w - 28) / 32, 0, Math.PI); c.fill(); }
    const g = c.createLinearGradient(0, h - 128, 0, h); g.addColorStop(0, '#ffcf7a'); g.addColorStop(1, '#fff1c9');
    c.fillStyle = g; c.beginPath(); c.moveTo(m, h - 132); c.quadraticCurveTo(m + 12, h - 60, m + 52, h); c.lineTo(m - 52, h); c.quadraticCurveTo(m - 12, h - 60, m, h - 132); c.fill();
    c.strokeStyle = '#8a2f3c'; c.lineWidth = 4; c.stroke();
  });
  // the glove by itself, knuckles up, so that it can move on its spring, and the box it lives in
  add('fist', 64, 70, (c) => {
    const lace = '#fbe6c2', line = (w: number, colour: string, path: () => void) => { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); path(); c.stroke(); };
    const hand = () => { c.moveTo(20, 52); c.quadraticCurveTo(8, 40, 11, 22); c.quadraticCurveTo(15, 4, 34, 4); c.quadraticCurveTo(54, 5, 54, 25); c.quadraticCurveTo(54, 40, 45, 52); };
    c.beginPath(); hand(); c.closePath(); c.strokeStyle = RIM; c.lineWidth = 2.6; c.stroke(); c.fillStyle = '#e5383b'; c.fill();
    c.fillStyle = 'rgba(90,10,30,.28)'; c.beginPath(); c.moveTo(45, 52); c.quadraticCurveTo(54, 40, 54, 25); c.quadraticCurveTo(52, 44, 26, 48); c.lineTo(20, 52); c.fill();
    c.fillStyle = '#e5383b'; c.beginPath(); c.ellipse(16, 34, 8, 13, 0.35, 0, 7); c.fill(); line(1.8, 'rgba(90,10,30,.5)', () => { c.ellipse(16, 34, 8, 13, 0.35, -1.5, 1.7); });
    for (const x of [27, 37, 46]) line(1.6, 'rgba(90,10,30,.35)', () => { c.moveTo(x, 6 + Math.abs(x - 34) * 0.12); c.quadraticCurveTo(x + 1.5, 13, x, 19); });
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(24, 13, 6, 3, -0.6, 0, 7); c.fill();
    c.fillStyle = lace; c.beginPath(); c.roundRect(16, 50, 33, 14, 4); c.fill(); line(1.6, '#c8453f', () => { c.moveTo(17, 57); c.lineTo(48, 57); });
  });
  add('fistbox', 84, 62, (c, w, h) => {
    c.save(); c.beginPath(); c.roundRect(3, 2, w - 6, h - 2, 4); c.clip();
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fbe6c2' : '#c8453f'; c.fillRect(3 + i * 13, 0, 13, h); }
    c.fillStyle = 'rgba(45,20,55,.22)'; c.fillRect(0, h - 14, w, 14); c.restore();
    c.strokeStyle = '#33213d'; c.lineWidth = 3; c.beginPath(); c.roundRect(3, 2, w - 6, h - 3, 4); c.stroke();
    c.fillStyle = '#e0a83a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 6.5 : 15; c.lineTo(w / 2 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.closePath(); c.fill(); c.strokeStyle = '#33213d'; c.lineWidth = 1.6; c.stroke();
  });
  // the ducks, once they are off their sticks. The last one is not quite a duck
  for (const cow of [false, true]) add(cow ? 'quack.cow' : 'quack.body', 72, 44, (c) => {
    const shape = () => { c.moveTo(4, 8); c.quadraticCurveTo(14, 18, 26, 14); c.quadraticCurveTo(44, 8, 60, 14); c.quadraticCurveTo(70, 22, 62, 32); c.quadraticCurveTo(52, 42, 34, 41); c.quadraticCurveTo(8, 40, 4, 8); };
    c.beginPath(); shape(); c.strokeStyle = RIM; c.lineWidth = 2.4; c.stroke(); c.fillStyle = cow ? '#fbf3e2' : '#f2c14e'; c.fill();
    c.save(); c.beginPath(); shape(); c.clip(); if (cow) { c.fillStyle = '#5b3d3a'; for (const [x, y, a, b] of [[16, 24, 9, 6], [36, 36, 8, 5], [56, 20, 9, 7]] as const) { c.beginPath(); c.ellipse(x, y, a, b, 0.4, 0, 7); c.fill(); } }
    c.fillStyle = 'rgba(120,60,20,.18)'; c.beginPath(); c.ellipse(36, 44, 32, 9, 0, 0, 7); c.fill(); c.restore();
  });
  for (const cow of [false, true]) for (const open of [false, true]) add(`quack.${cow ? 'moo' : 'head'}${open ? '.open' : ''}`, 44, 44, (c) => {
    c.fillStyle = cow ? '#fbf3e2' : '#f2c14e'; c.beginPath(); c.arc(19, 16, 11.5, 0, 7); c.fill(); c.beginPath(); c.moveTo(9, 20); c.quadraticCurveTo(12, 32, 7, 42); c.lineTo(27, 42); c.quadraticCurveTo(24, 32, 29, 21); c.fill();
    if (cow) { c.fillStyle = '#5b3d3a'; c.beginPath(); c.ellipse(13, 9, 6, 5, -0.5, 0, 7); c.fill(); c.fillStyle = '#efe4d0'; c.beginPath(); c.moveTo(16, 6); c.quadraticCurveTo(13, 1, 17, 0); c.lineTo(20, 5); c.fill(); }
    c.fillStyle = '#d9772b';
    if (open) { c.beginPath(); c.moveTo(29, 14); c.quadraticCurveTo(38, 8, 42, 9); c.quadraticCurveTo(37, 15, 30, 18); c.fill(); c.beginPath(); c.moveTo(29, 18); c.quadraticCurveTo(36, 21, 39, 27); c.quadraticCurveTo(31, 27, 27, 22); c.fill(); }
    else { c.beginPath(); c.moveTo(29, 13); c.quadraticCurveTo(38, 14, 42, 18); c.quadraticCurveTo(36, 23, 28, 21); c.fill(); }
    c.fillStyle = INK; c.beginPath(); c.arc(23, 13, 2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(23.7, 12.3, 0.7, 0, 7); c.fill();
  });
  for (const cow of [false, true]) add(cow ? 'quack.cowwing' : 'quack.wing', 34, 22, (c) => { c.fillStyle = cow ? '#e6d8c0' : '#d9a032'; c.beginPath(); c.moveTo(31, 5); c.quadraticCurveTo(18, 0, 6, 6); c.quadraticCurveTo(0, 9, 2, 12); c.quadraticCurveTo(8, 21, 20, 18); c.quadraticCurveTo(31, 15, 31, 5); c.fill(); });
  add('quack.foot', 18, 18, (c) => { c.strokeStyle = '#d9772b'; c.lineWidth = 3; c.beginPath(); c.moveTo(7, 1); c.lineTo(7, 14); c.stroke(); c.fillStyle = '#d9772b'; c.beginPath(); c.moveTo(4, 17); c.lineTo(7, 12); c.lineTo(17, 17); c.fill(); });
  add('heart', 24, 22, (c) => { c.fillStyle = '#e5383b'; c.beginPath(); c.moveTo(12, 20); c.bezierCurveTo(-4, 9, 4, -2, 12, 6); c.bezierCurveTo(20, -2, 28, 9, 12, 20); c.fill(); });
  add('flower', 40, 56, (c) => {
    c.strokeStyle = '#5f8f4a'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(18, 54); c.quadraticCurveTo(24, 36, 20, 20); c.stroke(); c.fillStyle = '#5f8f4a'; c.beginPath(); c.ellipse(28, 38, 8, 3.6, -0.6, 0, 7); c.fill();
    c.fillStyle = '#fff3dc'; for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; c.beginPath(); c.arc(20 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, 5.4, 0, 7); c.fill(); }
    c.fillStyle = '#e8a21c'; c.beginPath(); c.arc(20, 16, 5.6, 0, 7); c.fill();
  });
  add('pair', 150, 134, (c) => pair(c, null, 0));
  // The two of them as they were, for the end of the credits. He is years younger there, and only going grey.
  // In the water and in the window his hair stays white: there it must be plain at once that he is an old man.
  add('then', 150, 134, (c) => pair(c, null, 0, 'both', false, undefined, GREYING));
  for (let i = 0; i < WALK_FRAMES; i++) add(`then.walk${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0, 'both', true, undefined, GREYING));
  for (let i = 1; i <= HOPS; i++) add(`then.hop${i}`, 150, 134, (c) => pair(c, null, i * 2.5, 'both', false, undefined, GREYING));
  // keep them where they stand in the pair, so the hands still meet at PAIR.apart
  for (const who of ['old', 'kid'] as const) {
    add(`true.${who}`, 150, 134, (c) => pair(c, null, 0, who));
    for (let i = 0; i < WALK_FRAMES; i++) add(`true.${who}.walk${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0, who));
    for (let i = 0; i < WALK_FRAMES; i++) add(`true.${who}.ahead${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0, who, true));
    for (let i = 0; i < WALK_FRAMES; i++) add(`true.${who}.free${i}`, 150, 134, (c) => pair(c, (i / WALK_FRAMES) * Math.PI * 2, 0, who, who === 'old', 'walk'));
    add(`true.${who}.free`, 150, 134, (c) => pair(c, null, 0, who, who === 'old', 'walk'));
  }
  add('true.old.fly', 150, 134, (c) => pair(c, null, 0, 'old', true, 'fly'));
  for (const who of ['old', 'kid'] as const) for (let i = 1; i <= HOPS; i++) add(`true.${who}.hop${i}`, 150, 134, (c) => pair(c, null, i * 2.5, who));
  add('cap', TILE + 1, 14, (c, w) => {
    c.fillStyle = '#f6f4f1'; c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(1, 4, 8, 4); c.quadraticCurveTo(15, 0, 21, 4); c.quadraticCurveTo(w, 4, w, 12); c.quadraticCurveTo(24, 14, 19, 11); c.quadraticCurveTo(11, 15, 7, 11); c.fill();
  });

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
    c.fillStyle = '#7a3f47'; c.beginPath(); c.ellipse(482, 500, 250, 26, 0, 0, 7); c.fill(); c.strokeStyle = '#d9b48f'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(482, 500, 234, 21, 0, 0, 7); c.stroke();
    // cut the glass out, Window.ts draws behind it
    c.clearRect(wx, wy, ww, wh);
    c.strokeStyle = '#e9dccb'; c.lineWidth = 9; c.strokeRect(wx, wy, ww, wh); c.lineWidth = 3.5; c.beginPath(); c.moveTo(wx, wy + 70); c.lineTo(wx + ww, wy + 70); c.stroke();
    c.fillStyle = '#e9dccb'; c.beginPath(); c.roundRect(wx - 16, wy + wh, ww + 32, 11, 3); c.fill(); c.fillStyle = 'rgba(40,20,40,.25)'; c.fillRect(wx - 10, wy + wh + 11, ww + 20, 4);
    for (const side of [0, 1]) for (let i = 0; i < 4; i++) {
      const x0 = side ? wx + ww - 14 + i * 14 : wx - 42 + i * 14, tie = side ? 1 : -1;
      c.fillStyle = i % 2 ? '#c9605a' : '#efdcc0';
      c.beginPath(); c.moveTo(x0, 30); c.lineTo(x0 + 14.5, 30); c.quadraticCurveTo(x0 + 14.5 + tie * 7, 230, x0 + 14.5 + tie * 3, 392); c.lineTo(x0 + tie * 3, 392); c.quadraticCurveTo(x0 + tie * 7, 230, x0, 30); c.fill();
    }
    c.fillStyle = '#3a2b3b'; c.beginPath(); c.roundRect(wx - 58, 23, ww + 116, 8, 4); c.fill(); for (const x of [wx - 58, wx + ww + 58]) { c.beginPath(); c.arc(x, 27, 7, 0, 7); c.fill(); }
    c.fillStyle = '#33253a'; c.fillRect(20, 118, 118, 344); c.fillStyle = '#f7dfb4'; c.fillRect(28, 126, 102, 336); c.fillStyle = '#6b4c50'; c.beginPath(); c.moveTo(28, 126); c.lineTo(112, 134); c.lineTo(112, 470); c.lineTo(28, 462); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 3; c.strokeRect(42, 156, 54, 110); c.strokeRect(42, 292, 54, 130); c.fillStyle = '#e0b25a'; c.beginPath(); c.arc(103, 300, 4, 0, 7); c.fill();
    for (const [x, tw, top] of [[152, 84, 402], [772, 138, 398]] as const) { c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(x, top, tw, 8, 3); c.fill(); c.fillRect(x + 10, top + 6, 7, 482 - top - 6); c.fillRect(x + tw - 17, top + 6, 7, 482 - top - 6); }
    c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(738, 292, 160, 7, 3); c.fill(); for (const x of [758, 872]) c.fillRect(x, 299, 5, 12);
    c.strokeStyle = '#efe4d0'; c.lineWidth = 3; c.beginPath(); c.arc(799, 388, 5, -1.5, 1.5); c.stroke(); c.fillStyle = '#efe4d0'; c.beginPath(); c.roundRect(780, 379, 19, 18, [2, 2, 6, 6]); c.fill(); c.fillRect(775, 396, 30, 2.5);
    c.fillStyle = '#efe4d0'; c.beginPath(); c.arc(196, 150, 31, 0, 7); c.fill(); c.strokeStyle = '#3a2b3b'; c.lineWidth = 5; c.stroke();
    c.lineWidth = 2; for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; c.beginPath(); c.moveTo(196 + Math.sin(a) * 25, 150 - Math.cos(a) * 25); c.lineTo(196 + Math.sin(a) * (k % 3 ? 23 : 20), 150 - Math.cos(a) * (k % 3 ? 23 : 20)); c.stroke(); }
  });
  // the frame of a flip calendar. Ending.ts writes the date on it
  add('home.calendar', CALENDAR.w, CALENDAR.h, (c, w, h) => {
    c.fillStyle = '#33253a'; c.beginPath(); c.moveTo(7, 6); c.lineTo(w - 7, 6); c.lineTo(w - 1, h); c.lineTo(1, h); c.fill();
    c.fillStyle = '#a65a55'; c.beginPath(); c.roundRect(5, 8, w - 10, 14, [3, 3, 0, 0]); c.fill();
    c.fillStyle = '#efe4d0'; c.fillRect(5, 22, w - 10, h - 28); c.fillStyle = 'rgba(60,30,50,.2)'; c.fillRect(5, h - 8, w - 10, 2);
    c.strokeStyle = '#d9b48f'; c.lineWidth = 2; for (const x of [15, w - 15]) { c.beginPath(); c.arc(x, 7, 4, Math.PI * 0.9, Math.PI * 2.1); c.stroke(); }
  });
  add('home.balloon', 40, 50, (c) => { c.fillStyle = '#e5383b'; c.beginPath(); c.ellipse(20, 21, 15, 18.5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(20, 38); c.lineTo(15.5, 44); c.lineTo(24.5, 44); c.fill(); c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(14, 14, 3.4, 6, 0.5, 0, 7); c.fill(); });
  const lit = (c: CanvasRenderingContext2D, fill: string, path: () => void, rim = 2.4) => { c.beginPath(); path(); c.strokeStyle = 'rgba(255,230,185,.6)'; c.lineWidth = rim; c.stroke(); c.fillStyle = fill; c.fill(); };
  const stroke = (c: CanvasRenderingContext2D, colour: string, size: number, path: () => void) => { c.strokeStyle = colour; c.lineWidth = size; c.beginPath(); path(); c.stroke(); };
  // both are 240x270 with the floor at the bottom edge
  add('home.tomas', 240, 270, (c, _w, h) => {
    c.fillStyle = '#33253a'; for (const x of [70, 196]) c.fillRect(x, h - 22, 10, 22);
    c.fillStyle = '#5e4454'; c.beginPath(); c.moveTo(150, 72); c.quadraticCurveTo(156, 48, 186, 50); c.quadraticCurveTo(218, 52, 218, 84); c.lineTo(212, 246); c.lineTo(146, 246); c.fill();
    c.fillStyle = '#6a4d5e'; c.beginPath(); c.roundRect(64, 184, 140, 64, 12); c.fill();
    stroke(c, '#1c1427', 20, () => { c.moveTo(140, 172); c.lineTo(80, 173); c.lineTo(76, h - 18); });
    stroke(c, '#2a2038', 22, () => { c.moveTo(142, 176); c.lineTo(66, 177); c.lineTo(60, h - 18); });
    c.fillStyle = '#17101f'; c.beginPath(); c.roundRect(50, h - 15, 36, 13, 6); c.fill(); c.beginPath(); c.roundRect(32, h - 15, 40, 14, 6); c.fill();
    lit(c, '#3a2849', () => { c.moveTo(112, 98); c.quadraticCurveTo(134, 86, 156, 102); c.quadraticCurveTo(172, 136, 170, 188); c.lineTo(88, 190); c.quadraticCurveTo(82, 176, 92, 166); c.quadraticCurveTo(106, 152, 104, 128); c.quadraticCurveTo(104, 110, 112, 98); });
    c.fillStyle = '#e0a83a'; for (const y of [122, 140, 158]) { c.beginPath(); c.arc(112 - (y - 122) * 0.12, y, 2.3, 0, 7); c.fill(); }
  });
  add('home.arm', 240, 270, (c, _w, h) => {
    c.fillStyle = '#75566a'; c.beginPath(); c.roundRect(104, 176, 106, h - 196, 10); c.fill();
    c.fillStyle = '#8a677b'; c.beginPath(); c.roundRect(94, 162, 118, 23, 11); c.fill(); c.fillStyle = 'rgba(255,235,200,.16)'; c.beginPath(); c.roundRect(100, 164, 104, 5, 3); c.fill();
  });
  for (const [name, open] of [['home.tomas.head', false], ['home.tomas.look', true]] as const) add(name, 90, 90, (c) => {
    // neck is at 48,78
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
    stroke(c, '#e5383b', 11, () => { c.moveTo(36, 78); c.quadraticCurveTo(48, 83, 61, 77); }); stroke(c, '#c92f34', 9, () => { c.moveTo(42, 81); c.lineTo(39, 88); });
  });
  add('home.wren', 240, 270, (c, _w, h) => {
    stroke(c, '#33253a', 8, () => { c.moveTo(50, 104); c.quadraticCurveTo(60, 160, 60, 192); c.lineTo(52, h - 4); c.moveTo(126, 196); c.lineTo(130, h - 4); });
    stroke(c, '#5e4454', 13, () => { c.moveTo(55, 106); c.quadraticCurveTo(62, 134, 63, 158); });
    c.fillStyle = '#33253a'; c.beginPath(); c.roundRect(54, 190, 82, 9, 4); c.fill(); c.fillStyle = '#5e4454'; c.beginPath(); c.roundRect(58, 183, 78, 9, 4); c.fill();
    stroke(c, '#1c2438', 19, () => { c.moveTo(94, 173); c.lineTo(143, 174); c.quadraticCurveTo(150, 174, 150, 184); c.lineTo(146, h - 20); });
    stroke(c, '#2b3753', 21, () => { c.moveTo(92, 174); c.lineTo(155, 176); c.quadraticCurveTo(164, 176, 164, 187); c.lineTo(161, h - 20); });
    c.fillStyle = '#17101f'; for (const x of [138, 152]) { c.beginPath(); c.moveTo(x, h - 2); c.lineTo(x, h - 13); c.quadraticCurveTo(x + 10, h - 19, x + 20, h - 13); c.quadraticCurveTo(x + 36, h - 10, x + 36, h - 2); c.fill(); }
    lit(c, '#8c2f3a', () => {
      c.moveTo(91, 93); c.quadraticCurveTo(76, 97, 72, 116); c.quadraticCurveTo(67, 146, 71, 178); c.quadraticCurveTo(72, 187, 82, 187);
      c.lineTo(104, 187); c.quadraticCurveTo(122, 186, 121, 170); c.quadraticCurveTo(128, 136, 118, 110); c.quadraticCurveTo(115, 98, 107, 93); c.closePath();
    });
    stroke(c, '#74242f', 5, () => { c.moveTo(77, 184); c.lineTo(106, 184); c.quadraticCurveTo(118, 183, 118.5, 171); });
    stroke(c, '#a63a46', 8, () => { c.moveTo(91, 94); c.quadraticCurveTo(99, 99, 108, 94); });
  });
  for (const [name, open] of [['home.wren.head', false], ['home.wren.look', true]] as const) add(name, 90, 90, (c) => {
    // neck is at 40,78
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
  // The rides in their parts, see Rides.ts. Each is drawn round the middle of its back, where he stands
  add('duck.body', 100, 62, (c) => {
    c.fillStyle = '#f2c14e'; c.beginPath(); c.moveTo(20, 14); c.lineTo(80, 14); c.quadraticCurveTo(88, 26, 84, 38); c.quadraticCurveTo(76, 57, 50, 57); c.quadraticCurveTo(16, 56, 6, 8); c.quadraticCurveTo(13, 16, 20, 14); c.fill();
    c.fillStyle = 'rgba(150,80,20,.2)'; c.beginPath(); c.moveTo(12, 30); c.quadraticCurveTo(44, 50, 86, 32); c.quadraticCurveTo(78, 57, 50, 57); c.quadraticCurveTo(22, 56, 12, 30); c.fill();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(20, 14, 58, 2.5);
  });
  for (const open of [false, true]) add(`duck.head${open ? '.open' : ''}`, 44, 48, (c) => {
    c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(20, 15, 12, 0, 7); c.fill(); c.beginPath(); c.moveTo(8.5, 17); c.quadraticCurveTo(9, 34, 4, 46); c.lineTo(26, 46); c.quadraticCurveTo(23, 34, 30, 22); c.fill();
    c.fillStyle = '#d9772b';
    if (open) { c.beginPath(); c.moveTo(29, 11); c.quadraticCurveTo(38, 4, 43, 5); c.quadraticCurveTo(38, 13, 31, 16); c.fill(); c.beginPath(); c.moveTo(29, 17); c.quadraticCurveTo(37, 19, 40, 26); c.quadraticCurveTo(31, 27, 27, 22); c.fill(); }
    else { c.beginPath(); c.moveTo(29, 11); c.quadraticCurveTo(38, 13, 42, 17); c.quadraticCurveTo(36, 22, 29, 20); c.fill(); }
    if (open) { c.strokeStyle = p.ink; c.lineWidth = 1.9; c.beginPath(); c.moveTo(20, 9); c.lineTo(24.5, 12); c.lineTo(20, 15); c.stroke(); } else { c.fillStyle = p.ink; c.beginPath(); c.arc(23, 12, 2.1, 0, 7); c.fill(); }
  });
  add('duck.wing', 42, 26, (c) => { c.fillStyle = '#d9a032'; c.beginPath(); c.moveTo(38, 5); c.quadraticCurveTo(22, -1, 8, 6); c.quadraticCurveTo(0, 9, 1, 14); c.lineTo(9, 14); c.lineTo(8, 19); c.lineTo(17, 18); c.lineTo(18, 23); c.quadraticCurveTo(38, 21, 38, 5); c.fill(); });
  add('horse.pole', 8, 92, (c) => { const g = c.createLinearGradient(0, 0, 0, 88); g.addColorStop(0, 'rgba(255,223,154,0)'); g.addColorStop(1, p.light); c.strokeStyle = g; c.lineWidth = 4; c.beginPath(); c.moveTo(4, 2); c.lineTo(4, 90); c.stroke(); });
  add('horse.body', 80, 40, (c) => {
    c.fillStyle = p.trimA; c.beginPath(); c.moveTo(12, 10); c.quadraticCurveTo(40, 16, 68, 9); c.quadraticCurveTo(74, 24, 60, 34); c.lineTo(22, 34); c.quadraticCurveTo(8, 30, 12, 10); c.fill();
    c.fillStyle = p.trimB; c.beginPath(); c.roundRect(10, 6, 60, 12, 5); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(12, 6, 56, 2);
  });
  add('horse.head', 44, 40, (c) => {
    c.fillStyle = p.trimA; c.beginPath(); c.moveTo(1, 26); c.quadraticCurveTo(9, 14, 17, 6); c.lineTo(20, 1); c.lineTo(23, 7); c.lineTo(33, 17); c.quadraticCurveTo(33, 25, 24, 22); c.quadraticCurveTo(22, 34, 14, 40); c.lineTo(2, 38); c.fill();
    c.strokeStyle = p.trimB; c.lineWidth = 5; c.beginPath(); c.moveTo(15, 7); c.quadraticCurveTo(6, 15, 4, 25); c.stroke();
    c.fillStyle = p.ink; c.beginPath(); c.arc(23.5, 13.5, 1.6, 0, 7); c.fill();
  });
  add('horse.tail', 26, 34, (c) => { c.strokeStyle = p.trimB; c.lineWidth = 5; c.beginPath(); c.moveTo(21, 4); c.quadraticCurveTo(6, 9, 9, 29); c.stroke(); });
  add('horse.leg', 14, 32, (c) => { c.strokeStyle = p.trimA; c.lineWidth = 6; c.beginPath(); c.moveTo(7, 4); c.lineTo(7, 25); c.stroke(); c.strokeStyle = p.trimB; c.lineCap = 'butt'; c.beginPath(); c.moveTo(7, 24); c.lineTo(7, 29); c.stroke(); });
  add('striker', 60, 300, (c, w, h) => {
    c.fillStyle = PALETTES[2]!.near; c.fillRect(20, 30, 20, h); c.fillStyle = PALETTES[2]!.trimA; c.fillRect(26, 44, 8, h);
    c.fillStyle = PALETTES[2]!.trimB; for (let y = 60; y < h; y += 28) c.fillRect(20, y, 20, 4);
    c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(30, 26, 15, Math.PI, 0); c.lineTo(48, 32); c.lineTo(12, 32); c.fill(); c.beginPath(); c.arc(30, 35, 4, 0, 7); c.fill();
    c.fillStyle = p.trimB; c.fillRect(w / 2 - 6, h - 26, 12, 8);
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
    c.beginPath(); c.moveTo(12, 70); c.lineTo(12, 44); c.moveTo(46, 70); c.lineTo(46, 44); c.moveTo(62, 70); c.lineTo(62, 12); c.stroke();
    c.fillRect(6, 54, 46, 5); c.fillRect(6, 42, 46, 4);
  });
  // its shade sits loose on the post
  add('bench.lamp', 20, 14, (c) => { c.fillStyle = p.ground; c.beginPath(); c.moveTo(2, 12); c.lineTo(18, 12); c.lineTo(14, 1); c.lineTo(6, 1); c.fill(); });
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

function figure(c: CanvasRenderingContext2D, pose: Pose, p: Palette, inside = false) {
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
  }, inside ? '#d8bd92' : p.coat);
  // the lining: its seams, and the label that should be at the back of his neck
  if (inside) {
    c.strokeStyle = '#8c6a48'; c.lineWidth = 1.1; c.setLineDash([2.2, 1.8]);
    for (const k of [-0.62, 0, 0.62]) { c.beginPath(); c.moveTo(x + lean + k * 6, neck + 3); c.quadraticCurveTo(x + k * (9 + flare * 0.5), neck + 12, x + k * (12 + flare), hem - Math.abs(k) * 1.5); c.stroke(); }
    c.setLineDash([]); c.fillStyle = '#fff3dc'; c.fillRect(x + lean - 3.5, neck + 3, 5.5, 3.4);
  }
  c.strokeStyle = 'rgba(255,226,170,.28)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 3 + lean, neck + 3); c.quadraticCurveTo(x + 5, neck + 12, x + 4, hem + 1); c.stroke();
  c.strokeStyle = inside ? '#b8976c' : p.ink; c.lineWidth = 6; c.beginPath(); c.moveTo(x + lean, neck + 4);
  if (hand === 'back') c.quadraticCurveTo(x - 9, neck + 8, x - 7, neck + 14);
  else if (hand === 'up') c.lineTo(x + 5, neck - 17);
  else if (hand === 'out') { const [a, b] = pose.reach!; c.moveTo(x - 15 + lean, neck + 4 + a); c.quadraticCurveTo(x + lean, neck + 6, x + 16 + lean, neck + 4 + b); }
  else if (hand === 'belly') { c.quadraticCurveTo(x - 7, neck + 13, x + 5, foot - PLAYER_ART.neck + 17); }
  else if (hand === 'eye') { c.lineTo(x + 11, neck + 6); c.lineTo(x + 9 + lean, neck - 5); }
  else if (flare > 9) { c.moveTo(x - 17, neck - 1); c.quadraticCurveTo(x + lean, neck + 7, x + 20, neck - 2); }
  else c.quadraticCurveTo(x + 2 + Math.sin(arm) * 6, neck + 4 + Math.cos(arm) * 5, x + 2 + Math.sin(arm) * 13, neck + 4 + Math.cos(arm) * 11);
  c.stroke();
  c.strokeStyle = p.balloon; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 4 + lean, neck + 0.5); c.lineTo(x + 6 + lean, neck + 0.5); c.stroke();
  c.save(); c.translate(x + lean, neck - 1); c.rotate(nod); c.translate(-x - lean, 1 - neck);
  outline(() => { c.arc(x + 1 + lean, neck - 7.5, 7, 0, 7); }, p.ink);
  // the same red cap everywhere. In a chapter's own colours it vanishes into the sky
  c.fillStyle = PALETTES[1]!.trimB; c.beginPath(); c.ellipse(x + lean, neck - 11.5, 9, 4.6, -0.08, 0, 7); c.fill();
  c.fillStyle = p.ink; c.beginPath(); c.roundRect(x + 3 + lean, neck - 10.5, 9.5, 2.6, 1.3); c.fill();
  c.restore();
  if (hand === 'eye') { c.strokeStyle = inside ? '#b8976c' : p.coat; c.lineWidth = 5.4; c.beginPath(); c.moveTo(x + 11, neck + 6); c.lineTo(x + 8.5 + lean, neck - 5); c.stroke(); }
}
