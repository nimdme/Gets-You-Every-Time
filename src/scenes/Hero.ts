import type Phaser from 'phaser';
import { capOf, PLAYER_ART, RES, RUN_FRAMES } from '../art/textures.ts';

const SIZE = 0.82;
const STRIDE = 58;

export interface HeroLook { frame: string; x: number; y: number; face: number; tilt?: number; scale?: number; alpha?: number }

export class Hero {
  readonly img: Phaser.GameObjects.Image;
  private scarf: Phaser.GameObjects.Graphics;
  private rope: { x: number; y: number; px: number; py: number }[] = [];
  // what blows at the scarf, px/s². See RoomScene
  wind = { x: 0, y: 0 };
  // his coat is on inside out
  inside = false;
  private squash = 0;
  private squashSpeed = 0;
  private turn = 1;
  private tilt = 0;
  private walked = 0;
  private last = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    this.scarf = scene.add.graphics().setDepth(9);
    this.img = scene.add.image(0, 0, 'player.idle').setOrigin(0.5, PLAYER_ART.foot / PLAYER_ART.h).setDepth(10);
  }
  setDepth(d: number): void { this.img.setDepth(d); this.scarf.setDepth(d - 1); }
  setVisible(v: boolean): void { this.img.setVisible(v); this.scarf.setVisible(v); }

  // positive squashes, negative stretches
  kick(amount: number): void { this.squashSpeed += amount * 14; }
  // call this after moving the player somewhere else, or the scarf whips across the screen
  settle(x: number, y: number): void { this.rope = []; this.last = { x, y }; this.squash = this.squashSpeed = this.tilt = 0; }

  // where something tucked into his cap would be
  get cap(): { x: number; y: number; turn: number; side: number } {
    const { x, y, scaleX, scaleY, rotation, texture } = this.img, at = capOf(texture.key.split('.').at(-1)!), lx = at.x * scaleX * RES, ly = at.y * scaleY * RES, side = Math.sign(scaleX) || 1;
    return { x: x + lx * Math.cos(rotation) - ly * Math.sin(rotation), y: y + lx * Math.sin(rotation) + ly * Math.cos(rotation), turn: rotation + at.nod * side, side };
  }

  // something throws him, and the scarf comes after
  whip(x: number, y: number): void { this.rope.forEach((p, i) => { p.px += x * i * 0.35; p.py += y * i * 0.35; }); }
  // how often a foot has come down
  get steps(): number { return Math.floor((this.walked / STRIDE) * 2); }
  // goes by distance, so the feet never slide
  runFrame(): string { return `run${Math.floor((this.walked / STRIDE) * RUN_FRAMES) % RUN_FRAMES}`; }

  update(look: HeroLook, secs: number, time: number, calm: boolean): void {
    const { frame, x, y, face, tilt = 0, scale = 1, alpha = 1 } = look;
    const size = SIZE * scale;
    this.walked += Math.abs(x - this.last.x) / scale;
    this.last = { x, y };
    const n = Math.max(1, Math.ceil(secs / 0.008)), dt = secs / n;
    for (let i = 0; i < n; i++) {
      this.squashSpeed += (-this.squash * 420 - this.squashSpeed * 17) * dt;
      this.squash += this.squashSpeed * dt;
    }
    const s = Math.max(-0.28, Math.min(0.42, this.squash));
    const breathe = calm || (frame !== 'idle' && frame !== 'rest' && frame !== 'sit') ? 0 : Math.sin(time * 2.4) * 0.018;
    this.turn += (face - this.turn) * Math.min(1, secs * 18);
    const flat = Math.abs(this.turn) < 0.18 ? 0.18 * (face < 0 ? -1 : 1) : this.turn;
    this.tilt += (tilt - this.tilt) * Math.min(1, secs * 12);
    this.img.setTexture(`player.${this.inside ? 'in.' : ''}${frame}`).setPosition(x, y + 1).setRotation(this.tilt).setAlpha(alpha)
      .setScale((flat * (1 + s * 0.8 - breathe) * size) / RES, ((1 - s + breathe) * size) / RES);
    this.drawScarf(x - this.turn * 3 * size, y - PLAYER_ART.neck * size * (1 - s) + (frame === 'sit' ? 9 * size : 0) + (frame === 'crouch' ? 5 : 0), secs, time, size, alpha, calm);
  }

  private drawScarf(x: number, y: number, secs: number, time: number, size: number, alpha: number, calm: boolean): void {
    const link = 4.6 * size;
    if (!this.rope.length) this.rope = Array.from({ length: 7 }, (_, i) => ({ x: x - this.turn * i * link * 0.7, y: y + i * link * 0.6, px: x - this.turn * i * link * 0.7, py: y + i * link * 0.6 }));
    const dt = Math.min(secs, 1 / 30);
    const breeze = calm ? 0 : -this.turn * (50 + Math.sin(time * 5) * 45);
    for (const [i, p] of this.rope.entries()) {
      if (!i) { p.x = x; p.y = y; continue; }
      const vx = (p.x - p.px) * 0.93, vy = (p.y - p.py) * 0.93;
      p.px = p.x; p.py = p.y;
      const flutter = calm ? 0.4 : 1 + Math.sin(time * 19 + i * 1.3) * 0.35;
      p.x += vx + (breeze + this.wind.x * flutter) * dt * dt * (1 + i * 0.4) * 4;
      p.y += vy + (330 + this.wind.y * flutter + (calm ? 0 : Math.sin(time * 7 + i) * 220)) * dt * dt * 1.6;
    }
    for (let k = 0; k < 4; k++) for (let i = 1; i < this.rope.length; i++) {
      const a = this.rope[i - 1]!, b = this.rope[i]!;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, over = (d - link) / d;
      b.x -= dx * over; b.y -= dy * over;
    }
    this.scarf.clear();
    for (let i = 1; i < this.rope.length; i++) {
      const a = this.rope[i - 1]!, b = this.rope[i]!;
      this.scarf.lineStyle((4.4 - i * 0.3) * size, 0xe5383b, alpha).lineBetween(a.x, a.y, b.x, b.y);
      this.scarf.fillStyle(0xe5383b, alpha).fillCircle(b.x, b.y, (2.1 - i * 0.14) * size);
    }
  }
}
