import type Phaser from 'phaser';
import { RES, seeded } from '../art/textures.ts';
import { TILE } from '../core/room.ts';
import { DT, type Sim } from '../core/sim.ts';
import type { Effects } from './Effects.ts';

type Keep = <T extends Phaser.GameObjects.GameObject>(o: T) => T;
type Shape = Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Container;
interface View { v: Phaser.GameObjects.Container; turn?: Phaser.GameObjects.Image; hands?: Phaser.GameObjects.Image[]; tiles?: Phaser.GameObjects.Image[]; blur?: Phaser.GameObjects.Image[]; letters?: Phaser.GameObjects.Text[]; was: number | null; hop: number; puff: number; second?: number; fell?: boolean; gone?: boolean }
// something that has come loose and falls about
interface Bit { o: Shape; vx: number; vy: number; spin: number; life: number; foot: number }
export interface Told { thud(x: number, y: number): void; tick(x: number, odd: boolean): void }

const NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
// up past where it should stop, and a few shivers
const springy = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-t * 11) * Math.cos(t * 34));

// Draws what core/hazard.ts works out. The dark is drawn by the weather, from `gone`.
export class Hazards {
  // 0 to 1, how much of the light has gone
  gone = 0;
  private views: View[] = [];
  private bits: Bit[] = [];
  private scene: Phaser.Scene;
  private fx: Effects;
  private told: Told;
  private sim!: Sim;
  private keep!: Keep;
  private random = seeded(5);
  constructor(scene: Phaser.Scene, fx: Effects, told: Told) { this.scene = scene; this.fx = fx; this.told = told; }

  load(sim: Sim, keep: Keep): void {
    const { add } = this.scene;
    this.gone = 0; this.sim = sim; this.keep = keep; this.bits = []; this.random = seeded(5);
    this.views = (sim.def.hazards ?? []).map((h) => {
      const v = keep(add.container(h.x * TILE, h.y * TILE).setDepth(h.look === 'nails' ? (h.down ? 4 : 0.9) : 11)), img = (key: string, x = 0, y = 0) => add.image(x, y, key).setScale(1 / RES), view: View = { v, was: null, hop: 0, puff: 0 };
      if (h.look === 'nails') { view.tiles = Array.from({ length: h.w! }, (_, i) => img(h.down ? 'nails.board' : 'nails', i * TILE).setOrigin(0, h.down ? 0 : 1)); v.add(view.tiles); }
      if (h.look === 'mallet' || h.look === 'pendulum') {
        const r = h.r! * TILE;
        view.blur = [1, 2, 3, 4].map((n) => keep(img(h.look, 0, 0).setDepth(10.5 - n * 0.1).setAlpha(0)));
        v.add([add.rectangle(0, 0, h.look === 'mallet' ? 7 : 4, r, h.look === 'mallet' ? 0xc98b4d : 0xb98a34).setOrigin(0.5, 0), add.circle(0, 0, 6, 0x33213d), img(h.look, 0, r)]);
        // it hangs from something
        keep(add.rectangle(h.x * TILE, h.y * TILE, 6, 700, 0x33213d).setOrigin(0.5, 1).setDepth(-0.8));
      }
      if (h.look === 'ball') v.add(img('cork').setScale((h.w! * TILE) / 16 / RES));
      if (h.look === 'word') {
        // letter by letter, so it can come apart
        const letters = [...h.text!].map((c) => add.text(0, 0, c, { fontFamily: 'Rye, Georgia, serif', fontSize: '34px', color: '#f0d9d2', stroke: '#3a1620', strokeThickness: 5, resolution: RES }).setOrigin(0.5));
        const total = letters.reduce((n, l) => n + l.width - 5, 0), k = (h.w! * TILE) / total;
        let x = 0;
        for (const l of letters) { const w = (l.width - 5) * k; l.setPosition(x + w / 2, (h.h! * TILE) / 2).setScale(k, (h.h! * TILE) / 34); x += w; }
        view.letters = letters; v.add(letters);
      }
      if (h.look === 'roller') { view.turn = img('roller', -150, 0); view.hands = ['hour', 'minute'].map((n) => img(`roller.${n}`, -150, 0)); v.add([view.turn, ...view.hands]); }
      return view;
    });
  }

  // the floor just under here, within `by` px, or null
  floorAt(x: number, y: number, by: number): number | null {
    const { room, state } = this.sim, col = Math.floor(x / TILE), row = Math.floor(y / TILE);
    if (room.solid[row]?.[col] && !room.solid[row - 1]?.[col] && y - row * TILE <= by + 2) return row * TILE;
    const b = state.blocks.find((q) => q.solid && x > q.x && x < q.x + q.w && y >= q.y && y - q.y <= by + 2);
    return b ? b.y : null;
  }
  private loose(o: Shape, vx: number, vy: number, spin: number, life: number, foot: number): void { this.bits.push({ o: this.keep(o), vx, vy, spin, life, foot }); }
  shatter(i: number, push: number): void {
    const { v, letters } = this.views[i]!, calm = this.fx.calm, middle = (letters!.length - 1) / 2;
    letters!.forEach((l, n) => {
      // copies fall, the word itself may come round again
      const o = this.scene.add.text(v.x + l.x, v.y + l.y, l.text, l.style.toJSON() as Phaser.Types.GameObjects.Text.TextStyle).setResolution(RES).setOrigin(0.5).setScale(l.scaleX, l.scaleY).setRotation(l.rotation);
      this.loose(o.setDepth(11), calm ? 0 : push + (n - middle) * 46 + (this.random() - 0.5) * 70, calm ? 0 : -90 - this.random() * 190, calm ? 0 : (this.random() - 0.5) * 9, calm ? 0.7 : 1.7, 11);
    });
    this.views[i]!.gone = true;
    this.fx.crumble(v.x, v.y + 12, letters!.length * 18);
  }
  bounce(i: number, vx: number, vy: number): void {
    const { v } = this.views[i]!;
    this.views[i]!.gone = true;
    this.loose(this.scene.add.image(v.x, v.y, 'cork').setScale(1.3 / RES).setDepth(13), vx, vy, 16, 2, 7);
  }
  // written: the ones on the big clock, by hand
  numerals(x: number, y: number, dir: number, written = false): void {
    NUMERALS.forEach((n, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2, t = this.scene.add.text(x + Math.cos(a) * 14, y + Math.sin(a) * 14, written ? String(i || 12) : n, { fontFamily: written ? '"Gochi Hand", cursive' : 'Rye, Georgia, serif', fontSize: written ? '27px' : '19px', color: '#ffe3a8', stroke: '#33213d', strokeThickness: 3, resolution: RES }).setOrigin(0.5).setDepth(13);
      this.loose(t, Math.cos(a) * 190 + dir * 110, Math.sin(a) * 210 - 150, (i % 2 ? 1 : -1) * (3 + (i % 4)), 1.5, 8);
    });
  }
  // the middle of the big clock, and how far it has turned
  clock(i: number): { x: number; y: number; turn: number } | null { const { v } = this.views[i]!; return v.visible ? { x: v.x - 150, y: v.y, turn: v.x / 150 } : null; }

  // k is how far we are between two ticks
  draw(sim: Sim, k: number, secs: number, time: number, calm: boolean): void {
    let dark = 0;
    const live = sim.state.status === 'playing', tick = sim.state.tick - 1 + k, near = (x: number) => Math.abs(x - this.scene.cameras.main.midPoint.x) < 620;
    (sim.def.hazards ?? []).forEach((h, i) => {
      const view = this.views[i]!, { v } = view, at = sim.spot(i, tick), age = h.every ? 0 : (tick - sim.state.going[i]!) * DT, was = view.was;
      if (h.look === 'dark') { if (at) dark = Math.max(dark, at.hurts || at.k >= 1 ? (sim.spot(i)?.hurts ? 1 : 0) : at.k ** 1.6); return; }
      view.was = at?.k ?? null;
      // it comes round again whole. Nothing may hurt him that he cannot see
      if (view.gone && h.every && at && (was === null || at.k < was)) view.gone = false;
      v.setVisible(!!at && !view.gone);
      if (!at) {
        // it missed, and hit the ground instead
        if (h.look === 'word' && was !== null && !view.gone && near(v.x)) { this.shatter(i, 0); if (h.dy) this.told.thud(v.x, v.y); }
        return;
      }
      if (h.look === 'nails') {
        if (h.down) view.tiles!.forEach((q, n) => q.setAlpha(1).setY(calm ? 0 : Math.sin(time * 1.3 + n * 0.5) * 0.5));
        else if (h.waits) view.tiles!.forEach((q, n) => q.setScale(1 / RES, (calm ? Math.min(1, age / 0.1) : Math.max(0.05, springy(age - Math.min(0.05, n * 0.018)) * 1.12)) / RES));
        if (h.waits && was === null && !calm) for (let n = 0; n < h.w!; n++) { this.fx.crumble(v.x + n * TILE, v.y - 6, 22); this.fx.chips(v.x + (n + 0.5) * TILE, v.y - 4, 3); }
      } else if (h.look === 'mallet' || h.look === 'pendulum') {
        // before it goes, it creaks
        const waiting = !!h.waits && !at.hurts;
        v.setRotation(-at.angle + (waiting && !calm ? Math.sin(time * 1.9 + h.x) * 0.035 : 0));
        const before = sim.spot(i, tick - 2) ?? at, fast = waiting ? 0 : Math.min(1, Math.abs(at.angle - before.angle) * 9);
        view.blur!.forEach((o, n) => {
          const q = sim.spot(i, tick - (n + 1) * 1.7)!;
          o.setPosition(h.x * TILE + Math.sin(q.angle) * h.r! * TILE, h.y * TILE + Math.cos(q.angle) * h.r! * TILE).setRotation(-q.angle).setAlpha(calm || !q.hurts ? 0 : fast * 0.34 * (1 - n * 0.22)).setVisible(true);
        });
        // low over the ground
        if (!calm && !waiting && Math.sign(at.angle) !== Math.sign(before.angle) && h.look === 'mallet') { const x = h.x * TILE, y = (h.y + h.r! + 0.7) * TILE; this.fx.land(x, y, 0.7); this.fx.chips(x, y - 4, 5); }
      } else if (h.look === 'roller') {
        const front = (at.x + at.w) * TILE, beat = front / 95, up = Math.abs(Math.sin(beat)), hop = calm ? 0 : up * 34, n = Math.floor(beat / Math.PI), flat = calm ? 0 : Math.max(0, 1 - up * 5) * 0.07;
        v.setPosition(front, sim.room.rows * TILE - 190 - hop + flat * 150 - (calm ? 0 : 560 * Math.max(0, 1 - age / 0.4) ** 2)).setScale(1 + flat, 1 - flat); view.turn!.setRotation(front / 150);
        // the hands run backwards, and stop at four when it has caught him. It is four on the wall in the last scene too
        view.hands!.forEach((o, q) => o.setRotation(!live ? (q ? 0 : (Math.PI * 2) / 3) : -front / (q ? 34 : 210)));
        const second = Math.floor(front / 45);
        if (live && view.second !== undefined && second !== view.second) this.told.tick(front - 150, second % 2 > 0);
        view.second = second;
        if (view.was !== null && was === null) view.fell = false;
        if (!view.fell && age > 0.4) { view.fell = true; if (!calm) { this.told.thud(front - 150, v.y + 150); this.fx.land(front - 150, v.y + 148, 1); this.fx.chips(front - 150, v.y + 140, 16); } }
        if (n !== view.hop && near(front)) { if (view.hop && !calm) { this.told.thud(front - 150, v.y + 150); this.fx.land(front - 150, v.y + 148, 1); this.fx.chips(front - 120, v.y + 140, 9); } view.hop = n; }
        if (!calm && (view.puff += secs) > 0.05) { view.puff = 0; this.fx.crumble(front - 230 + this.random() * 120, v.y + 138, 24); }
      } else if (h.look === 'ball') {
        v.setPosition((at.x + at.w / 2) * TILE, (at.y + at.h / 2) * TILE).setRotation(calm ? 0 : time * -13);
        if (was !== null && at.k < was && near(v.x)) { this.fx.crumble(v.x - 8, v.y, 22); this.fx.spark(v.x, v.y, 5); }
        if (!calm && !view.gone && (view.puff += secs) > 0.06) { view.puff = 0; this.fx.step(v.x + 6, v.y); }
      } else {
        // spat out: it swells, shakes and stretches the way it is going
        const speed = h.dy ? at.k : 0.5;
        v.setPosition(at.x * TILE, at.y * TILE).setAlpha(Math.min(1, at.k * 9));
        view.letters!.forEach((l, n) => { if (!view.gone && !calm) l.setAngle(Math.sin(time * 31 + n * 2.3) * 5).setY((h.h! * TILE) / 2 + Math.sin(time * 27 + n * 1.7) * 1.8 - (h.dy ? speed * 5 * (n % 2) : 0)); });
        if (!calm) v.setScale(1, h.dy ? 1 + speed * 0.35 : 1);
        if (!calm && !view.gone && (view.puff += secs) > 0.045) { view.puff = 0; this.fx.step(v.x + this.random() * h.w! * TILE, v.y); }
      }
    });
    this.tumble(secs, calm);
    // it goes slowly and comes back slowly, and never flickers
    this.gone = live ? (dark > this.gone ? dark : Math.max(dark, this.gone - secs * 1.4)) : this.gone;
  }
  private tumble(secs: number, calm: boolean): void {
    this.bits = this.bits.filter((b) => {
      b.life -= secs;
      if (b.life <= 0) { b.o.destroy(); return false; }
      if (!calm) {
        b.vy += 1050 * secs; b.o.x += b.vx * secs; b.o.y += b.vy * secs; b.o.rotation += b.spin * secs;
        const y = b.vy > 0 ? this.floorAt(b.o.x, b.o.y + b.foot, b.vy * secs + 3) : null;
        if (y !== null) { b.o.y = y - b.foot; b.vy *= -0.42; b.vx *= 0.68; b.spin *= 0.55; }
      }
      b.o.setAlpha(Math.min(1, b.life / 0.35));
      return true;
    });
  }
}
