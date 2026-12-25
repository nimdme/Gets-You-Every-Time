import type Phaser from 'phaser';
import { seeded } from '../art/textures.ts';

const W = 96, H = 56;
const random = seeded(77);
const FLAKES = Array.from({ length: 90 }, () => ({ x: random() * 1040, y: random() * 600, s: 0.8 + random() * 1.9, v: 0.5 + random() }));

/** Fog, snow and wind, drawn over the view. */
export class Weather {
  private fogImage: Phaser.GameObjects.Image;
  private texture: Phaser.Textures.CanvasTexture;
  private lines: Phaser.GameObjects.Graphics;
  private blown = 0;
  /** How strongly the wind shows, from 0 to 1. */
  private gust = 0;

  constructor(scene: Phaser.Scene) {
    this.texture = scene.textures.exists('fog') ? scene.textures.get('fog') as Phaser.Textures.CanvasTexture : scene.textures.createCanvas('fog', W, H)!;
    this.fogImage = scene.add.image(0, 0, 'fog').setOrigin(0).setScale(1008 / W, 588 / H).setDepth(35).setVisible(false);
    this.lines = scene.add.graphics().setDepth(34);
  }

  /** Covers everything except round holes of light. Positions are in world pixels. */
  fog(strength: number, colour: string, left: number, top: number, holes: { x: number; y: number; r: number }[]): void {
    this.fogImage.setVisible(strength > 0.01);
    if (strength <= 0.01) return;
    const c = this.texture.getContext(), k = W / 1008;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, W, H);
    c.globalAlpha = strength; c.fillStyle = colour; c.fillRect(0, 0, W, H);
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out';
    for (const h of holes) {
      const x = (h.x - left + 24) * k, y = (h.y - top + 24) * k, r = h.r * k;
      if (r <= 0.1) continue;
      const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    this.texture.refresh();
    this.fogImage.setPosition(left - 24, top - 24);
  }

  update(secs: number, time: number, left: number, top: number, snow: number, wind: number, dir: number, calm: boolean): void {
    this.gust += (wind - this.gust) * (1 - Math.exp(-secs * 7));
    const g = this.lines.clear();
    if (!snow && this.gust < 0.01) return;
    if (!calm) this.blown += secs * (26 + this.gust * 620) * (dir || -1);
    if (snow) for (const [i, f] of FLAKES.entries()) {
      if (i >= FLAKES.length * snow || (calm && i % 3)) continue;
      const x = (((f.x + this.blown * f.v + (calm ? 0 : Math.sin(time + i) * 12)) % 1040) + 1040) % 1040, y = (f.y + time * (calm ? 8 : 34) * f.v) % 600;
      g.fillStyle(0xf4f1ee, 0.35 + f.s * 0.2).fillCircle(left - 40 + x, top - 30 + y, f.s);
    }
    if (this.gust > 0.01) for (let i = 0; i < 26; i++) {
      const f = FLAKES[i]!, long = 60 + f.v * 90;
      const x = (((f.x * 1.2 + (calm ? 0 : this.blown * (1.2 + f.v))) % 1200) + 1200) % 1200;
      g.lineStyle(1.6, 0xf4f1ee, this.gust * (0.12 + f.s * 0.12)).lineBetween(left - 120 + x, top + f.y * 0.9, left - 120 + x + long, top + f.y * 0.9);
    }
  }
}
