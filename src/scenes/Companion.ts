import type Phaser from 'phaser';
import { RES, TALL, WALK_FRAMES } from '../art/textures.ts';

const SIZE = 0.84, STRIDE = 74;
export const BESIDE = 44;

/** SPOILER: this is Wren, grown up. The tall figure with the lantern, who walks beside the player and catches them. */
export class Companion {
  readonly img: Phaser.GameObjects.Image;
  private lamp: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private arm: Phaser.GameObjects.Graphics;
  private walked = 0;
  private face = 1;
  private trail: { x: number; y: number }[] = [];
  x = 0;
  y = 0;
  frame = 'idle';
  shown = false;

  constructor(scene: Phaser.Scene) {
    this.glow = scene.add.image(0, 0, 'glow').setScale(1.9 / RES).setDepth(7);
    this.arm = scene.add.graphics().setDepth(11);
    this.img = scene.add.image(0, 0, 'tall.idle').setOrigin(0.5, TALL.foot / TALL.h).setDepth(8);
    this.lamp = scene.add.image(0, 0, 'lantern').setOrigin(0.5, 0.08).setScale(0.62 / RES).setDepth(8.5);
    this.show(false);
  }
  show(v: boolean): void { this.shown = v; for (const o of [this.img, this.lamp, this.glow, this.arm]) o.setVisible(v); }
  place(x: number, y: number): void { this.x = x; this.y = y; this.trail = [{ x, y }]; }
  alpha(a: number): void { for (const o of [this.img, this.lamp, this.arm]) o.setAlpha(a); this.glow.setAlpha(a * 0.75); }
  /** Where the lantern hangs, in world pixels. */
  get light() { return { x: this.lamp.x, y: this.lamp.y + 12 }; }

  /** Follows in the player's footsteps, a little way behind. */
  follow(x: number, y: number, secs: number): void {
    const last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - x, last.y - y) > 5) this.trail.push({ x, y });
    let left = 0;
    for (let i = this.trail.length - 1; i > 0; i--) {
      const a = this.trail[i]!, b = this.trail[i - 1]!;
      left += Math.hypot(a.x - b.x, a.y - b.y);
      if (left > BESIDE) { this.trail.splice(0, i - 1); break; }
    }
    const to = this.trail[0]!;
    if (left > BESIDE || Math.abs(to.x - this.x) > 1) this.toward(to.x, to.y, secs);
  }
  toward(x: number, y: number, secs: number, rate = 14): void {
    const k = 1 - Math.exp(-secs * rate);
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
  }

  private was = { x: 0 };
  update(secs: number, time: number, calm: boolean, face: number, hand?: { x: number; y: number }): void {
    const step = this.x - this.was.x;
    this.was.x = this.x;
    this.walked += Math.abs(step);
    this.face = face;
    const moving = Math.abs(step) > secs * 18;
    this.frame = hand ? 'reach' : moving ? `walk${Math.floor((this.walked / STRIDE) * WALK_FRAMES) % WALK_FRAMES}` : 'idle';
    const breathe = calm ? 0 : Math.sin(time * 1.9) * 0.008;
    this.img.setTexture(`tall.${this.frame}`).setPosition(this.x, this.y + 1).setScale((face * SIZE) / RES, (SIZE * (1 + breathe)) / RES);
    const swing = calm ? 0 : Math.sin(time * 2.2) * 0.1 + (moving ? Math.sin(this.walked * 0.12) * 0.14 : 0);
    this.lamp.setPosition(this.x + face * 21 * SIZE, this.y - 50 * SIZE).setRotation(swing);
    this.glow.setPosition(this.lamp.x, this.lamp.y + 12);
    this.arm.clear();
    if (!hand) return;
    // The hand that catches. When it cannot reach, the end of the red scarf does.
    const sx = this.x + this.face * 5, sy = this.y - 58 * SIZE, far = Math.hypot(hand.x - sx, hand.y - sy), k = Math.min(1, 34 / far);
    const hx = sx + (hand.x - sx) * k, hy = sy + (hand.y - sy) * k;
    if (k < 1) {
      this.arm.lineStyle(4, 0xe5383b).beginPath().moveTo(hx, hy);
      for (let i = 1; i <= 12; i++) { const t = i / 12; this.arm.lineTo(hx + (hand.x - hx) * t, hy + (hand.y - hy) * t + Math.sin(t * Math.PI) * 13 + (calm ? 0 : Math.sin(time * 11 + i) * 1.5)); }
      this.arm.strokePath();
    }
    this.arm.lineStyle(5.5, 0x6d2433).lineBetween(sx, sy, hx, hy).fillStyle(0xfbe6c2).fillCircle(hx, hy, 3.2);
  }
}
