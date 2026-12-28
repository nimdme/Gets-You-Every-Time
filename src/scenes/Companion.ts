import type Phaser from 'phaser';
import { BESIDE, Follower } from '../core/follow.ts';
import type { Sim } from '../core/sim.ts';
import { RES, TALL, WALK_FRAMES } from '../art/textures.ts';

import { Spring } from './Spring.ts';

const SIZE = 0.84, STRIDE = 74;
export { BESIDE };

export class Companion {
  readonly img: Phaser.GameObjects.Image;
  private lamp: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private arm: Phaser.GameObjects.Graphics;
  private walked = 0;
  private turn = 1;
  readonly feet = new Follower();
  x = 0;
  y = 0;
  frame = 'idle';
  // how what they stand on has moved, see Rides.ts
  ride = { x: 0, y: 0 };
  shown = false;
  // he has gone over the edge, and they look down after him
  leaning = false;
  // they have just come down from a hop
  landed = false;
  private give = new Spring(300, 15);
  private swing = new Spring(42, 2.6);

  constructor(scene: Phaser.Scene) {
    this.glow = scene.add.image(0, 0, 'glow').setScale(1.9 / RES).setDepth(7);
    this.arm = scene.add.graphics().setDepth(11);
    this.img = scene.add.image(0, 0, 'tall.idle').setOrigin(0.5, TALL.foot / TALL.h).setDepth(8);
    this.lamp = scene.add.image(0, 0, 'lantern').setOrigin(0.5, 0.08).setScale(0.62 / RES).setDepth(8.5);
    this.show(false);
  }
  show(v: boolean): void { this.shown = v; for (const o of [this.img, this.lamp, this.glow, this.arm]) o.setVisible(v); }
  place(x: number, y: number): void { this.x = x; this.y = y; this.feet.place(x, y); this.was.x = x; }
  alpha(a: number): void { for (const o of [this.img, this.lamp, this.arm]) o.setAlpha(a); this.glow.setAlpha(a * 0.75); }
  get light() { return { x: this.lamp.x, y: this.lamp.y + 12 }; }

  follow(sim: Sim, secs: number): void {
    const before = this.feet.hop;
    this.feet.update(sim, secs);
    this.landed = !!before && !this.feet.hop;
    if (this.landed) { this.give.v += 2.1; this.swing.v += this.feet.face * 2.4; }
    if (!before && this.feet.hop) { this.give.v -= 1.6; this.swing.v -= this.feet.face * 1.6; }
    this.x = this.feet.x;
    this.y = this.feet.y;
  }
  // he came down hard, beside them
  flinch(): void { this.give.v += 1.3; this.swing.v += 1.5; }
  toward(x: number, y: number, secs: number, rate = 14): void {
    const k = 1 - Math.exp(-secs * rate);
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
  }

  private was = { x: 0 };
  update(secs: number, time: number, calm: boolean, face: number, hand?: { x: number; y: number; thrown?: number; pull?: number }): void {
    const step = this.x - this.was.x, hop = this.feet.hop;
    this.was.x = this.x;
    this.turn += (face - this.turn) * Math.min(1, secs * 14);
    const flat = Math.abs(this.turn) < 0.2 ? 0.2 * (face < 0 ? -1 : 1) : this.turn;
    if (!hop) this.walked += Math.abs(step);
    const moving = Math.abs(step) > secs * 18;
    this.frame = hand ? 'reach' : hop ? 'walk2' : moving ? `walk${Math.floor((this.walked / STRIDE) * WALK_FRAMES) % WALK_FRAMES}` : this.leaning ? 'lean' : 'idle';
    const breathe = calm ? 0 : Math.sin(time * 1.9) * 0.008, pull = hand?.pull ?? 0, give = Math.max(-0.09, Math.min(0.1, this.give.run(0, secs))) * (calm ? 0.3 : 1);
    this.img.setTexture(`tall.${this.frame}`).setPosition(this.x + this.ride.x, this.y + this.ride.y + 1).setScale((flat * SIZE * (1 + give * 0.7)) / RES, (SIZE * (1 + breathe - give)) / RES).setRotation(hop ? face * 0.06 : -face * 0.13 * pull);
    // the lamp trails behind them, and swings on when they stop
    const speed = secs ? Math.max(-320, Math.min(320, step / secs)) : 0, hangs = this.swing.run((speed / 320) * 0.42, secs), swing = calm ? hangs * 0.2 : hangs + Math.sin(time * 2.2) * 0.05;
    this.lamp.setPosition(this.x + this.ride.x + (hand ? -face * 13 : flat * 21) * SIZE, this.y + this.ride.y - 50 * SIZE).setRotation(swing);
    this.glow.setPosition(this.lamp.x, this.lamp.y + 12);
    this.arm.clear();
    if (!hand) return;
    const sx = this.x + face * (5 - 8 * pull), sy = this.y - 58 * SIZE, far = Math.hypot(hand.x - sx, hand.y - sy) || 1, k = Math.min(1, 34 / far), out = hand.thrown ?? 1;
    const hx = sx + (hand.x - sx) * k, hy = sy + (hand.y - sy) * k;
    if (k < 1) {
      const slack = (1 - pull) * Math.min(26, far * 0.16) + 1.5, point = (t: number) => ({ x: hx + (hand.x - hx) * t, y: hy + (hand.y - hy) * t + Math.sin(t * Math.PI) * slack + (calm ? 0 : Math.sin(time * 11 + t * 9) * 1.4 * (1 - pull) * t) });
      this.arm.lineStyle(4.2, 0xe5383b).beginPath().moveTo(hx, hy);
      for (let i = 1; i <= 14; i++) { const q = point((i / 14) * out); this.arm.lineTo(q.x, q.y); }
      this.arm.strokePath();
      const tip = point(out);
      this.arm.fillStyle(0xe5383b).fillCircle(tip.x, tip.y, 2.1);
      if (out >= 1) this.arm.lineStyle(4.6, 0xe5383b).lineBetween(hand.x - 7, hand.y + 1.5, hand.x + 7, hand.y + 1.5);
    }
    this.arm.lineStyle(5.5, 0x6d2433).lineBetween(sx, sy, hx, hy).fillStyle(0xfbe6c2).fillCircle(hx, hy, 3.2);
  }
}
