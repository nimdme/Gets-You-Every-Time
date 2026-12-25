import type { Sim } from './sim.ts';
import { PLAYER } from './sim.ts';
import { TILE } from './room.ts';

export const BESIDE = 44;
/** How far from an edge the companion stops, and the biggest step that needs no hop. */
const EDGE = 11, STEP = 14;
const WALK = 270;

/** Somewhere to stand: a run of ground (`id` is null) or a block. */
interface Span { id: string | null; l: number; r: number; y: number }
interface Hop { x: number; y: number; id: string | null; to: { x: number; y: number }; offset: number; t: number; secs: number; high: number; saving?: boolean }

const clamp = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

/**
 * Where the companion is. They always stand on something, or are in the middle of a short hop
 * from one foothold to the next. They never copy the player's path through the air.
 */
export class Follower {
  x = 0;
  y = 0;
  /** 1 or -1, the way they are looking. */
  face = 1;
  walking = false;
  hop: Hop | null = null;
  private speed = 0;
  private on: string | null = null;
  private block = { x: 0, y: 0 };
  /** Seconds the player has been standing somewhere the companion is not. */
  private apart = 0;
  private ground: Span[] = [];
  private room: unknown = null;

  place(x: number, y: number): void { Object.assign(this, { x, y, hop: null, speed: 0, on: null, apart: 0, face: 1, walking: false }); }

  update(sim: Sim, secs: number): void {
    const { player: p, rescue } = sim.state, spans = this.spans(sim), x0 = this.x;
    const px = p.x + PLAYER.w / 2, py = p.y + PLAYER.h;
    this.ride(spans);
    if (this.hop && (!rescue || this.hop.saving)) this.fly(spans, secs);
    else if (rescue) {
      // Stand firm a step back from the edge, on the side away from the drop.
      const tx = rescue.tx + PLAYER.w / 2, side = Math.sign(rescue.x - rescue.tx) || 1, home = this.under(spans, tx, rescue.ty + PLAYER.h);
      if (home) {
        const [l, r] = this.reach(spans, home), at = clamp(tx - side * BESIDE, l + EDGE, r - EDGE), mine = this.under(spans, this.x, this.y);
        if (!this.hop && mine && this.reach(spans, mine)[0] === l && Math.abs(at - this.x) < 160) this.walk(at, secs, 520);
        else {
          this.leap(home, at, clamp(Math.hypot(at - this.x, home.y - this.y) / 900, 0.2, 0.38));
          this.hop!.saving = true;
        }
      }
      this.face = side;
    } else {
      const mine = this.under(spans, this.x, this.y), goal = p.grounded ? this.under(spans, px, py) : null;
      if (!mine) {
        const to = goal ?? this.nearest(spans);
        if (to) this.leap(to, this.landing(spans, to, px));
      } else {
        const [l, r] = this.reach(spans, mine), away = this.x - px, side = Math.sign(away) || -1;
        const together = goal && this.reach(spans, goal)[0] === l;
        this.apart = goal && !together ? this.apart + secs : 0;
        // Close enough is close enough. Only step aside if he is right on top of them.
        const near = Math.abs(away) <= BESIDE + 6, crowded = together && Math.abs(away) < 34 && Math.abs(p.vx) < 5;
        const at = crowded ? px + side * BESIDE : near && !(goal && !together) ? this.x : px + side * BESIDE;
        const stand = clamp(at, l + EDGE, r - EDGE), arrived = Math.abs(stand - this.x) < 8;
        if (goal && !together && this.apart > 0.1 && (arrived || this.apart > 0.55)) this.leap(goal, this.landing(spans, goal, px));
        else this.walk(stand, secs, WALK);
        if (!this.walking) this.face = Math.abs(away) > 12 ? -side : this.face;
      }
    }
    const step = this.x - x0;
    if (this.hop && Math.abs(step) > 0.1) this.face = Math.sign(step);
  }

  private walk(to: number, secs: number, top: number): void {
    const gap = to - this.x, want = Math.abs(gap) < 1 ? 0 : clamp(gap * 9, -top, top), most = (top * 7) * secs;
    this.speed += clamp(want - this.speed, -most, most);
    const step = this.speed * secs;
    this.x = Math.abs(step) > Math.abs(gap) && Math.sign(step) === Math.sign(gap) ? to : this.x + step;
    this.walking = Math.abs(this.speed) > 22;
    if (this.walking) this.face = Math.sign(this.speed);
  }

  private leap(to: Span, x: number, secs?: number): void {
    const far = Math.hypot(x - this.x, to.y - this.y);
    this.hop = { x: this.x, y: this.y, id: to.id, to: { x, y: to.y }, offset: x - to.l, t: 0, secs: secs ?? clamp(0.3 + far / 750, 0.34, 1), high: clamp(18 + far * 0.16, 20, 70) };
    this.speed = 0; this.apart = 0; this.on = null; this.walking = false;
  }
  private fly(spans: Span[], secs: number): void {
    const h = this.hop!, block = h.id === null ? null : spans.find((s) => s.id === h.id);
    if (block) h.to = { x: block.l + h.offset, y: block.y };
    h.t = Math.min(1, h.t + secs / h.secs);
    this.x = h.x + (h.to.x - h.x) * h.t;
    this.y = h.y + (h.to.y - h.y) * h.t - h.high * 4 * h.t * (1 - h.t);
    if (h.t < 1) return;
    this.hop = null;
    this.hold(spans);
  }
  /** Moves with whatever they are standing on. */
  private ride(spans: Span[]): void {
    if (this.hop) return;
    const b = this.on === null ? null : spans.find((s) => s.id === this.on);
    if (b) { this.x += b.l - this.block.x; this.y += b.y - this.block.y; }
    this.hold(spans);
  }
  private hold(spans: Span[]): void {
    const s = this.under(spans, this.x, this.y);
    this.on = s?.id ?? null;
    if (s) { this.y = s.y; this.block = { x: s.l, y: s.y }; }
  }
  private landing(spans: Span[], to: Span, px: number): number {
    const [l, r] = this.reach(spans, to);
    return clamp(px + (Math.sign(this.x - px) || -1) * BESIDE, l + EDGE, r - EDGE);
  }

  private under(spans: Span[], x: number, y: number): Span | null {
    let best: Span | null = null;
    for (const s of spans) if (x >= s.l - PLAYER.w / 2 && x <= s.r + PLAYER.w / 2 && Math.abs(s.y - y) <= STEP && (!best || Math.abs(s.y - y) < Math.abs(best.y - y) || (x >= s.l && x <= s.r && (x < best.l || x > best.r)))) best = s;
    return best;
  }
  /** Everything that can be walked to from here without a hop. */
  private reach(spans: Span[], from: Span): [number, number] {
    let { l, r } = from, y0 = from.y, y1 = from.y;
    for (let more = true; more;) {
      more = false;
      for (const s of spans) {
        if (s.l < l - 0.5 && s.r >= l - 3 && Math.abs(s.y - y0) <= STEP) { l = s.l; y0 = s.y; more = true; }
        if (s.r > r + 0.5 && s.l <= r + 3 && Math.abs(s.y - y1) <= STEP) { r = s.r; y1 = s.y; more = true; }
      }
    }
    return [l, r];
  }
  private nearest(spans: Span[]): Span | null {
    const far = (s: Span) => Math.hypot(clamp(this.x, s.l, s.r) - this.x, s.y - this.y);
    return spans.reduce<Span | null>((a, s) => (!a || far(s) < far(a) ? s : a), null);
  }
  private spans(sim: Sim): Span[] {
    if (this.room !== sim.room) {
      this.room = sim.room;
      this.ground = [];
      const { solid, cols } = sim.room;
      solid.forEach((row, y) => {
        for (let x = 0; x < cols; x++) {
          if (!row[x] || solid[y - 1]?.[x]) continue;
          const l = x;
          while (x + 1 < cols && row[x + 1] && !solid[y - 1]?.[x + 1]) x++;
          this.ground.push({ id: null, l: l * TILE, r: (x + 1) * TILE, y: y * TILE });
        }
      });
    }
    return [...this.ground, ...sim.state.blocks.filter((b) => b.solid && b.visible && !b.dropping).map((b) => ({ id: b.id, l: b.x, r: b.x + b.w, y: b.y }))];
  }
}
