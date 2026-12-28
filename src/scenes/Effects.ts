import type Phaser from 'phaser';
import { RES } from '../art/textures.ts';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

export class Effects {
  calm = false;
  private scene: Phaser.Scene;
  private left: Emitter;
  private right: Emitter;
  private soft: Emitter;
  private scraps: Emitter;
  private sparks: Emitter;
  private bits: Emitter;
  private motes: Emitter;
  private down: Emitter;
  private moteWait = 0;
  private rockets: Emitter[];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const dust = (x: [number, number], y: [number, number], life: number) => scene.add.particles(0, 0, 'puff', {
      speedX: { min: x[0], max: x[1] }, speedY: { min: y[0], max: y[1] }, lifespan: { min: life * 0.6, max: life },
      scale: { start: 0.42, end: 1.05 }, alpha: { start: 0.75, end: 0 }, tint: 0xfbe6c2, emitting: false,
    }).setDepth(7);
    this.left = dust([-230, -40], [-60, -5], 560);
    this.right = dust([40, 230], [-60, -5], 560);
    this.soft = dust([-28, 28], [-38, -4], 460);
    this.scraps = scene.add.particles(0, 0, 'scrap', {
      speed: { min: 80, max: 330 }, angle: { min: 205, max: 335 }, gravityY: 620, lifespan: { min: 600, max: 1300 },
      scale: { start: 0.75, end: 0.25 }, rotate: { min: 0, max: 540 }, tint: [0xfbe6c2, 0xcf4b45, 0xffdf9a], emitting: false,
    }).setDepth(20);
    this.sparks = scene.add.particles(0, 0, 'puff', {
      speed: { min: 30, max: 170 }, lifespan: { min: 400, max: 950 }, scale: { start: 0.34, end: 0 }, alpha: { start: 1, end: 0 },
      gravityY: -50, tint: [0xffdf9a, 0xffb65c, 0xfff1c9], emitting: false,
    }).setDepth(21);
    this.bits = scene.add.particles(0, 0, 'scrap', {
      speed: { min: 90, max: 300 }, angle: { min: 215, max: 325 }, gravityY: 1100, lifespan: { min: 350, max: 800 },
      scale: { start: 0.7, end: 0.2 }, rotate: { min: 0, max: 720 }, tint: [0x7a4f35, 0xa5642f, 0x33213d], emitting: false,
    }).setDepth(20);
    this.rockets = [[0xffdf9a, 0xfff1c9], [0xff7a66, 0xffc2a0], [0x9ad8d2, 0xfff1c9]].map((tint) => scene.add.particles(0, 0, 'puff', {
      speed: { min: 60, max: 210 }, lifespan: { min: 900, max: 1900 }, scale: { start: 0.3, end: 0.02 }, alpha: { start: 1, end: 0 },
      gravityY: 70, tint, emitting: false,
    }).setDepth(-29));
    this.down = scene.add.particles(0, 0, 'scrap', {
      speedX: { min: -70, max: 70 }, speedY: { min: -130, max: -40 }, gravityY: 90, lifespan: { min: 900, max: 1600 },
      scaleX: { start: 0.8, end: 0.5 }, scaleY: { start: 0.42, end: 0.3 }, alpha: { start: 1, end: 0 }, rotate: { min: -200, max: 200 }, tint: [0xf2c14e, 0xffe08a], emitting: false,
    }).setDepth(11);
    this.motes = scene.add.particles(0, 0, 'puff', {
      speedX: { min: -16, max: 10 }, speedY: { min: -16, max: -5 }, lifespan: 5200, scale: { min: 0.1, max: 0.24 },
      alpha: { values: [0, 0.75, 0.5, 0] }, tint: 0xffe3a8, emitting: false,
    }).setDepth(15);
  }

  firework(x: number, y: number, colour: number): void {
    const e = this.rockets[colour % this.rockets.length]!;
    e.explode(this.n(46), x, y);
    e.explode(this.n(20), x + 4, y - 3);
  }
  private n(count: number): number { return this.calm ? Math.ceil(count / 3) : count; }
  ring(x: number, y: number, size: number, tall = 1): void {
    if (this.calm) return;
    const r = this.scene.add.image(x, y, 'ring').setDepth(7).setScale((0.15 * size) / RES, (0.15 * size * tall) / RES);
    this.scene.tweens.add({
      targets: r, scaleX: (size * 1.15) / RES, scaleY: (size * 0.9 * tall) / RES, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => r.destroy(),
    });
  }
  step(x: number, y: number): void { if (!this.calm) this.soft.explode(1, x, y - 2); }
  jump(x: number, y: number): void { this.soft.explode(this.n(5), x, y - 2); }

  // power is 0 to 1
  land(x: number, y: number, power: number): void {
    const count = this.n(2 + power * 12);
    this.left.explode(count, x - 5, y - 3);
    this.right.explode(count, x + 5, y - 3);
    if (power > 0.45) this.ring(x, y - 1, 0.5 + power * 0.9);
    if (power > 0.75) { this.scraps.explode(this.n(12), x, y - 4); this.ring(x, y - 1, 0.6); }
  }
  crumble(x: number, y: number, w: number): void { for (let i = 0; i < w; i += 22) this.soft.explode(this.n(2), x + i + 10, y + 4); }
  confetti(x: number, y: number, count: number): void { this.scraps.explode(this.n(count), x, y); }
  // splinters and bits of floor
  chips(x: number, y: number, count: number): void { this.bits.explode(this.n(count), x, y); }
  feathers(x: number, y: number, count: number): void { if (!this.calm) this.down.explode(count, x, y); }
  spark(x: number, y: number, count: number): void { this.sparks.explode(this.n(count), x, y); }

  steam(x: number, y: number, w: number, h: number, speed: number): Emitter {
    const e = this.scene.add.particles(0, 0, 'puff', {
      x: { min: x + 8, max: x + w - 8 }, y: y + h, speedY: { min: -speed * 1.15, max: -speed * 0.75 }, speedX: { min: -9, max: 9 },
      lifespan: (h / speed) * 1000, scale: { start: 0.35, end: 1.7 }, alpha: { values: [0, 0.42, 0.26, 0] }, tint: 0xfff3dc,
      frequency: this.calm ? 200 : 55, quantity: 1,
    }).setDepth(3);
    e.fastForward(2500);
    return e;
  }
  drift(secs: number, x: number, y: number): void {
    if (this.calm || (this.moteWait -= secs) > 0) return;
    this.moteWait = 0.35;
    this.motes.explode(1, x + Math.random() * 960, y + 120 + Math.random() * 400);
  }
}
