import type Phaser from 'phaser';
import { PAPER } from '../art/textures.ts';
import { ramp } from './Film.ts';

// the loose half, in the drawing's own px
const FROM = 66, WIDE = PAPER.w - FROM, TALL = PAPER.h / 2, POINTS = 41, PIECE = WIDE / (POINTS - 1);
// how far away the eye is, for the perspective
const EYE = 420;
const LOOSE = 1.5, GONE = 5;

// Half of the drawing, as one sheet that bends. It flutters when somebody comes near, and then the wind takes it.
// Its points are worked out in depth too, so it curls towards you and away. The front and the back are two ropes
// on the same points, and each shows only the parts that face you.
export class TornPage {
  private front: Phaser.GameObjects.Rope;
  private back: Phaser.GameObjects.Rope;
  private t = 0;
  private free = 0;
  // Added up frame by frame. Never work it out from the time: its speed changes, and it would jump.
  private beat = 0;
  private from = { x: 0, y: 0, size: 1, turn: 0 };
  gone = false;
  onRip: () => void = () => {};

  constructor(scene: Phaser.Scene, keep: (o: Phaser.GameObjects.Rope) => void) {
    [this.back, this.front] = ['drawing.torn.back', 'drawing.torn.off'].map((key) => {
      const o = scene.add.rope(0, 0, key, undefined, Array.from({ length: POINTS }, (_, x) => ({ x, y: 0 }))).setDepth(1.05), { u0, u1, v0, v1 } = o.frame;
      for (let i = 0; i < POINTS; i++) { const u = u0 + ((FROM + i * PIECE) / PAPER.w) * (u1 - u0); o.uv.set([u, v0, u, v1], i * 4); }
      keep(o);
      return o;
    }) as [Phaser.GameObjects.Rope, Phaser.GameObjects.Rope];
  }
  hide(): void { this.gone = true; this.front.setVisible(false); this.back.setVisible(false); }

  // x and y are where the whole drawing stands, bottom middle
  update(secs: number, x: number, y: number, size: number, turn: number, near: number, calm: boolean): void {
    if (this.gone) return;
    // once it has started it does not stop halfway
    if (this.t || near > 0.45) this.t += secs;
    if (!this.free && this.t > (calm ? 1 : LOOSE)) { this.free = this.t; this.from = { x, y, size, turn }; this.onRip(); this.front.setDepth(14); this.back.setDepth(13.9); }
    const gone = this.free ? this.t - this.free : 0;
    if (gone > (calm ? 1.2 : GONE)) { this.hide(); return; }
    const { x: ax, y: ay, size: s, turn: at } = this.free ? this.from : { x, y, size, turn };
    const go = calm ? 0 : gone, pull = calm ? 0 : ramp(this.t, 0, LOOSE), off = ramp(go, 0, 0.8);
    this.beat += secs * (5 + 4 * pull - 4.5 * ramp(go, 0, 1.2));

    // Off with a tug, then up and away in slow swoops, turning over as it goes.
    const dx = 80 * go + 48 * go * go + 26 * Math.sin(go * 2.1) * off, dy = -34 * go - 26 * go * go + 34 * Math.sin(go * 1.9) * off;
    const roll = (ramp(go, 0.15, 2.3) + ramp(go, 1.9, 4.6)) * Math.PI * 2, spin = at + (0.42 * Math.sin(go * 1.7) - 0.1 * go) * off;
    const wave = pull * (0.62 - 0.22 * off), curl = pull * (0.75 - 0.35 * off);

    // along the sheet: how it is tilted, and where that puts it
    const tilt: number[] = [], px = [0], pz = [0];
    for (let i = 0; i < POINTS; i++) {
      const u = i / (POINTS - 1), held = 1 - (1 - u) * (1 - off);
      tilt.push(roll + curl * (u - 0.5 * off) + wave * Math.sin(u * 4 - this.beat) * held);
      if (i) { const a = (tilt[i - 1]! + tilt[i]!) / 2; px.push(px[i - 1]! + Math.cos(a) * PIECE); pz.push(pz[i - 1]! + Math.sin(a) * PIECE); }
    }
    // on the wall it hangs from the tear, in the air it turns about its middle
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / POINTS, mx = (mean(px) - WIDE / 2) * off, mz = mean(pz) * off;
    const cos = Math.cos(spin), sin = Math.sin(spin), arm = FROM - PAPER.w / 2 + (WIDE / 2) * off, lift = (WIDE / 2) * off;
    const ox = ax + (Math.cos(at) * arm + Math.sin(at) * TALL) * s + dx, oy = ay + (Math.sin(at) * arm - Math.cos(at) * TALL) * s + dy;
    for (let i = 0; i < POINTS; i++) {
      const k = (EYE / (EYE - (pz[i]! - mz))) * s, lx = (px[i]! - mx - lift) * k, ly = TALL * k, facing = Math.cos(tilt[i]!), slope = Math.sin(tilt[i]!);
      for (const [o, side] of [[this.front, 1], [this.back, -1]] as const) {
        const v = Math.round(255 * Math.max(0.6, Math.min(1, 0.97 - 0.24 * slope * side - 0.1 * (1 - Math.abs(facing)) - (side < 0 ? 0.05 : 0)))), shown = facing * side > 0 ? 1 : 0;
        o.vertices.set([ox + lx * cos + ly * sin, oy + lx * sin - ly * cos, ox + lx * cos - ly * sin, oy + lx * sin + ly * cos], i * 4);
        o.colors.fill((v << 16) | (v << 8) | v, i * 2, i * 2 + 2);
        o.alphas.fill(shown, i * 2, i * 2 + 2);
      }
    }
    const alpha = calm ? 1 - ramp(gone, 0, 1.1) : 1 - ramp(gone, GONE - 0.8, GONE);
    // these points are ours, so it must not work them out again
    for (const o of [this.front, this.back]) { o.setAlpha(alpha); o.dirty = false; }
  }
}
