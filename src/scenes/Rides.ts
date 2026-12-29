import type Phaser from 'phaser';
import { RES } from '../art/textures.ts';
import type { Look } from '../core/types.ts';
import { Spring } from './Spring.ts';

// What he rides on: ducks, horses, boats and gondolas. Only for show: the floor he stands on in core/sim.ts never moves
// because of any of this. Every part hangs on a spring, so it always gives way, swings past, and settles.
type Img = Phaser.GameObjects.Image;
type Box = Phaser.GameObjects.Container;
interface View { rock: Box; art: Box; parts: Record<string, Img> }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const LEGS: [x: number, y: number, rest: number][] = [[-18, 24, 0.54], [-12, 26, -0.27], [16, 25, -0.98], [10, 26, 0.08]];
// Phones draw one texture at a time, so the parts of a ride share a sheet. Otherwise every head and leg is a call of its own
const PARTS = ['duck.body', 'duck.head', 'duck.head.open', 'duck.wing', 'horse.pole', 'horse.tail', 'horse.leg', 'horse.body', 'horse.head', 'boat', 'gondola'];
const SHEET = 'rides';
function sheet(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHEET)) return;
  const GAP = 4, WIDE = 1024, at: [key: string, x: number, y: number, w: number, h: number][] = [];
  let x = GAP, y = GAP, row = 0;
  for (const key of PARTS) {
    const { width: w, height: h } = scene.textures.getFrame(key)!;
    if (x + w + GAP > WIDE) { x = GAP; y += row + GAP; row = 0; }
    at.push([key, x, y, w, h]); x += w + GAP; row = Math.max(row, h);
  }
  const all = scene.textures.createCanvas(SHEET, WIDE, y + row + GAP)!, c = all.getContext();
  for (const [key, px, py, w, h] of at) { c.drawImage(scene.textures.get(key).getSourceImage() as CanvasImageSource, px, py, w, h); all.add(key, 0, px, py, w, h); }
  all.refresh();
}
// how far above the boat its ropes meet
const ROPE = 150;

export class Ride {
  readonly look: Look;
  private wide: number;
  private flip: number;
  private seed: number;
  private views: View[] = [];
  private dip: Spring; private tilt: Spring;
  private head = new Spring(95, 6.5); private wing = new Spring(120, 8); private tail = new Spring(60, 4); private gallop = new Spring(14, 6);
  private flap = 0; private call = 0; private phase = 0;
  // somebody is on it, and how far from its middle
  private rider: number | null = null;
  private since = 9;
  // where the middle of its back is, compared with the block
  x = 0; y = 0; turn = 0;

  constructor(look: Look, wide: number, flip: boolean, seed: number) {
    this.look = look; this.wide = wide; this.flip = flip ? -1 : 1; this.seed = seed;
    const [a, b, c, d] = { duck: [125, 6.4, 95, 5], horse: [95, 5.2, 80, 5.5], boat: [240, 13, 15, 1.5], gondola: [240, 13, 15, 1.5] }[look] as [number, number, number, number];
    this.dip = new Spring(a, b); this.tilt = new Spring(c, d);
  }
  // how far it reaches to each side, for the water
  get half(): number { return this.look === 'duck' ? this.wide * 0.62 : this.wide / 2; }

  view(scene: Phaser.Scene): Box {
    sheet(scene);
    const parts: Record<string, Img> = {}, size = this.look === 'duck' || this.look === 'horse' ? this.wide / 60 : 1;
    const add = (name: string, key: string, x: number, y: number, ox: number, oy: number) => (parts[name] = scene.add.image(x, y, SHEET, key).setOrigin(ox, oy).setScale(1 / RES));
    if (this.look === 'duck') { add('body', 'duck.body', 0, 0, 0.5, 14 / 62); add('head', 'duck.head', 27, 8, 14 / 44, 42 / 48); add('wing', 'duck.wing', 15, 9, 0.9, 0.24); }
    else if (this.look === 'horse') {
      add('pole', 'horse.pole', 0, 0, 0.5, 80 / 92); add('tail', 'horse.tail', -28, 6, 0.82, 0.1);
      LEGS.forEach(([x, y], i) => add(`leg${i}`, 'horse.leg', x, y, 0.5, 0.1).setTint(i % 2 ? 0xffffff : 0xdccfc6));
      add('body', 'horse.body', 0, 0, 0.5, 6 / 40); add('head', 'horse.head', 24, 8, 8 / 44, 30 / 40);
    } else add('body', this.look, 0, 0, 0.5, ROPE / 190);
    const art = scene.add.container(0, 0, Object.values(parts)).setScale(this.flip * size, size), rock = scene.add.container(this.wide / 2, 0, [art]);
    if (parts.pole) { rock.add(parts.pole); rock.sendToBack(parts.pole); }
    this.views.push({ rock, art, parts });
    return rock;
  }

  // speed: how fast he comes down, px/s. off: where, from the middle
  land(speed: number, off: number, vx: number, weight = 1): number {
    const hard = clamp(speed / 620, 0.18, 1) * weight, side = off / (this.wide / 2);
    this.rider = off; this.since = 0;
    if (this.look === 'boat' || this.look === 'gondola') { this.dip.v += 95 * hard; this.tilt.v += (-side * 0.42 - clamp(vx / 260, -1, 1) * 0.3) * hard; return hard; }
    this.dip.v += (this.look === 'duck' ? 175 : 150) * hard;
    this.tilt.v += side * 1.5 * hard + clamp(vx / 260, -1, 1) * 0.35 * hard;
    // it did not expect that
    this.head.v += (this.look === 'duck' ? 6 : 5) * hard; this.tail.v += 7 * hard; this.wing.v -= 13 * hard;
    this.flap = 0.55 + 0.35 * hard; this.call = 0.32; this.gallop.v += 3;
    return hard;
  }
  // he pushes off, or slips off the end
  leave(off: number, vx: number, jumped: boolean): void {
    const side = clamp(off / (this.wide / 2), -1.3, 1.3), hard = jumped ? 1 : 0.4;
    this.rider = null; this.since = 0;
    if (this.look === 'boat' || this.look === 'gondola') { this.dip.v += 70 * hard; this.tilt.v += (clamp(vx / 260, -1, 1) * 0.42 - side * 0.12) * hard; return; }
    this.dip.v += 105 * hard; this.tilt.v += side * 1.1 * hard - clamp(vx / 260, -1, 1) * 0.6 * hard;
    this.head.v -= 5 * hard; this.tail.v -= 6 * hard; this.wing.v -= 8 * hard; this.flap = 0.3 * hard;
  }
  stay(off: number): void { this.rider = off; }
  // the other end of the belt: nothing carries over
  forget(): void { for (const q of [this.dip, this.tilt, this.head, this.wing, this.tail]) q.at = q.v = 0; this.rider = null; }

  // him: where he is, from the middle of its back
  update(secs: number, time: number, calm: boolean, him: { x: number; y: number }): void {
    const small = calm ? 0.25 : 1, swings = this.look === 'boat' || this.look === 'gondola', on = this.rider !== null, side = on ? this.rider! / (this.wide / 2) : 0;
    this.since += secs; this.flap = Math.max(0, this.flap - secs); this.call = Math.max(0, this.call - secs);
    // It watches him when he is close, and looks up after him when he has gone
    const ahead = him.x * this.flip, far = Math.hypot(him.x, him.y), sees = on ? 0 : clamp(1 - (far - 70) / 160, 0, 1);
    const look = on ? 0 : sees * clamp(ahead > -10 ? Math.atan2(him.y + 14, Math.max(24, ahead)) : -0.5, -0.62, 0.22);
    for (let left = Math.min(secs, 0.1); left > 0; left -= 0.008) {
      const dt = Math.min(0.008, left);
      this.dip.step(on ? (swings ? 2 : 3.5) : 0, dt);
      this.tilt.step(on ? (swings ? -side * 0.035 : side * 0.06) : 0, dt);
      this.head.step(look, dt); this.wing.step(0, dt); this.tail.step(0, dt); this.gallop.step(on ? 1 : 0, dt);
    }
    this.phase += secs * (2.4 + 7 * Math.max(0, this.gallop.at));
    const s = this.seed, bob = calm ? 0 : this.look === 'duck' ? Math.sin(time * 2.1 + s) * 1.5 : 0, rock = calm ? 0 : swings ? Math.sin(time * 1.3 + s) * 0.022 : this.look === 'duck' ? Math.sin(time * 1.6 + s * 2) * 0.025 : 0;
    this.turn = this.tilt.at * small + rock;
    this.x = swings ? -Math.sin(this.turn) * ROPE : 0;
    this.y = this.dip.at * small + bob + (swings ? (Math.cos(this.turn) - 1) * ROPE : 0);
    const flap = this.flap > 0 && !calm ? Math.sin(this.flap * 44) * 0.75 * Math.min(1, this.flap * 3) : 0;
    for (const { rock: r, art, parts: p } of this.views) {
      r.setPosition(this.wide / 2 + this.x, 0).setRotation(swings ? this.turn : 0);
      art.setPosition(0, swings ? this.dip.at * small : this.y).setRotation(swings ? 0 : this.turn);
      if (this.look === 'duck') {
        p.head!.setFrame(this.call > 0 ? 'duck.head.open' : 'duck.head').setRotation(this.head.at * small - this.turn * this.flip * 0.6).setY(8 + this.dip.v * 0.012 * small);
        p.wing!.setRotation(this.wing.at * 0.32 * small + flap);
      } else if (this.look === 'horse') {
        p.head!.setRotation(this.head.at * 0.55 * small - this.turn * this.flip * 0.5 + (calm ? 0 : Math.sin(this.phase * 2) * 0.05 * this.gallop.at));
        p.tail!.setRotation(-this.tail.at * 0.7 * small + (calm ? 0 : Math.sin(this.phase + 1) * (0.07 + 0.25 * Math.max(0, this.gallop.at))));
        LEGS.forEach(([, , rest], i) => p[`leg${i}`]!.setRotation(rest * (1 - 0.35 * this.gallop.at) + (calm ? 0 : Math.sin(this.phase * 1.4 + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.7) * (0.03 + 0.5 * Math.max(0, this.gallop.at))) - this.dip.v * 0.0016 * small * (i < 2 ? 1 : -1)));
      }
    }
  }
}
