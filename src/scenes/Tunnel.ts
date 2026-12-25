import Phaser from 'phaser';
import { PALETTES } from '../art/palettes.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const RINGS = 9, GAP = 0.12, FAR = 1240, SEGMENTS = 112, SCALLOPS = 14;
/** When the first ring covers the whole picture, and when the last has gone by. */
const COVERED = 1.02, OVER = RINGS * GAP + 1.05;

/**
 * The way in: tent openings, one inside another, that fly past until the last one opens on the game.
 * They begin as a dot at the title's balloon. `swap` runs once, while nothing of the scene can be seen.
 */
export class Tunnel {
  private g: Phaser.GameObjects.Graphics;
  private t = 0;
  private swapped = false;
  private s: RoomScene;
  private from: { x: number; y: number };
  private swap: () => void;
  private colours: number[];
  /** `chapter` is the one being entered. Positions are in the view, 960 by 540. */
  constructor(s: RoomScene, chapter: number, from: { x: number; y: number }, swap: () => void) {
    this.s = s; this.from = from; this.swap = swap;
    this.g = s.add.graphics().setDepth(90);
    const p = PALETTES[chapter]!, hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;
    this.colours = [hex(p.trimB), hex(p.trimA), hex(p.light), hex(p.ink)];
  }
  /** Returns false when it is over. */
  update(secs: number): boolean {
    this.t += secs;
    const calm = this.s.calm, t = this.t;
    if (!this.swapped && t >= (calm ? 0.4 : COVERED)) { this.swapped = true; this.swap(); }
    const g = this.g.clear().setPosition(this.s.left, this.s.top), ink = this.colours[3]!;
    if (calm) {
      g.fillStyle(ink, this.swapped ? 1 - ramp(t, 0.45, 0.95) : ramp(t, 0, 0.38)).fillRect(-40, -40, 1040, 620);
      if (t < 0.95) return true;
      g.destroy();
      return false;
    }
    const move = ramp(t, 0, 0.85), cx = this.from.x + (480 - this.from.x) * move, cy = this.from.y + (270 - this.from.y) * move;
    const radius = (i: number) => { const u = t - i * GAP; return u <= 0 ? 0 : 14 * (Math.exp(4.5 * u) - 1); };
    // Every ring turns, and its neighbour turns the other way.
    const turn = (i: number) => i * 0.22 + t * (i % 2 ? 0.5 : -0.5);
    const edge = (i: number, a: number, by = 1): [number, number] => {
      const r = Math.min(FAR, radius(i) * by * (1 + 0.075 * Math.abs(Math.sin((SCALLOPS * (a - turn(i))) / 2))));
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    // Each opening is made of canvas panels, every other one a little darker, and its pieces turn with it.
    const band = (i: number, colour: Phaser.Display.Color, light: number, outer: (a: number) => [number, number], inner: (a: number) => [number, number]) => {
      for (let k = 0; k < SEGMENTS; k++) {
        const a = turn(i) + (k / SEGMENTS) * Math.PI * 2, b = turn(i) + ((k + 1.04) / SEGMENTS) * Math.PI * 2, [p, q, r, s] = [outer(a), outer(b), inner(a), inner(b)];
        const l = light * (Math.floor((k * SCALLOPS * 2) / SEGMENTS) % 2 ? 0.86 : 1);
        g.fillStyle(Phaser.Display.Color.GetColor(colour.red * l, colour.green * l, colour.blue * l));
        g.fillTriangle(p[0], p[1], q[0], q[1], r[0], r[1]).fillTriangle(q[0], q[1], s[0], s[1], r[0], r[1]);
      }
    };
    for (let i = 0; i < RINGS; i++) {
      const out = radius(i), into = radius(i + 1);
      if (!out || into >= FAR) continue;
      // Deeper in, it is darker.
      const c = Phaser.Display.Color.IntegerToColor(this.colours[i % 2]!), light = 0.4 + 0.6 * Math.min(1, out / 480);
      band(i, c, light, (a) => edge(i, a), (a) => edge(i + 1, a));
      // The canvas in front throws a shadow on the one behind.
      band(i, c, light * 0.66, (a) => edge(i, a), (a) => { const [p, q] = [edge(i, a, 0.94), edge(i + 1, a)]; return Math.hypot(p[0] - cx, p[1] - cy) > Math.hypot(q[0] - cx, q[1] - cy) ? p : q; });
      // Light bulbs along every other opening.
      if (i % 2 === 0 && out < 1100) for (let k = 0; k < SCALLOPS; k++) {
        const a = turn(i) + (k / SCALLOPS) * Math.PI * 2, r = out * 0.94, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, size = out * 0.017;
        g.fillStyle(this.colours[2]!, 0.28).fillCircle(x, y, size * 2.3).fillStyle(this.colours[2]!).fillCircle(x, y, size);
      }
    }
    // Paper scraps caught in the rush.
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399, u = (t * 1.35 + ((i * 37) % 46) / 46) % 1, r = 30 + 900 * u ** 2.6, w = 3 + 13 * u, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, spin = t * 7 + i;
      if (r > radius(0)) continue;
      g.fillStyle(this.colours[i % 3]!, Math.min(1, u * 3) * (1 - ramp(t, OVER - 0.6, OVER - 0.1)));
      const [ux, uy, vx, vy] = [Math.cos(spin) * w, Math.sin(spin) * w, -Math.sin(spin) * w * 0.5, Math.cos(spin) * w * 0.5];
      g.fillTriangle(x - ux, y - uy, x + vx, y + vy, x + ux, y + uy).fillTriangle(x - ux, y - uy, x + ux, y + uy, x - vx, y - vy);
    }
    if (t < OVER) return true;
    g.destroy();
    return false;
  }
}
