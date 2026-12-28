import { stopsOf, wayOf, type Stop } from '../content/flight.ts';
import { DT, PLAYER } from '../core/sim.ts';
import type { Point } from '../core/types.ts';
import { readTime } from '../ui/captions.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const STEPS = 16;
// a smooth line through all the points, measured in px
function smooth(points: Point[]): { at: (d: number) => Point; long: number; near: (p: Point) => number } {
  const line: (Point & { d: number })[] = [];
  const curve = (a: number, b: number, c: number, e: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3);
  points.forEach((p, i) => {
    const q = points[i + 1];
    if (!q) return;
    const o = points[i - 1] ?? p, r = points[i + 2] ?? q;
    for (let k = i ? 1 : 0; k <= STEPS; k++) {
      const x = curve(o.x, p.x, q.x, r.x, k / STEPS), y = curve(o.y, p.y, q.y, r.y, k / STEPS), was = line.at(-1);
      line.push({ x, y, d: was ? was.d + Math.hypot(x - was.x, y - was.y) : 0 });
    }
  });
  const long = line.at(-1)!.d;
  return {
    long,
    at: (d) => {
      const i = Math.max(1, line.findIndex((p) => p.d >= Math.min(d, long))), a = line[i - 1]!, b = line[i]!, k = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d || 1)));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    },
    near: (p) => line.reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best)).d,
  };
}

// A room that is skipped: the balloon carries him through it, slowly where there is something to tell.
export class Flight {
  private s: RoomScene;
  private stops: (Stop & { d: number })[];
  private way: ReturnType<typeof smooth>;
  private t = 0;
  private d = 0;
  private speed = 0;
  private clock = 0;
  // how long until he goes on from here
  private stay = 0;
  private cruise: number;
  constructor(s: RoomScene) {
    this.s = s;
    const { state, def } = s.sim, p = state.player, from = { x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h };
    // a line that is being said when he takes off is read to the end first
    this.stay = s.host.captions.busy ? 1.6 : 0;
    const stops = stopsOf(def, from, s.host.told);
    this.way = smooth(wayOf(def, stops, from));
    let last = 0;
    this.stops = stops.map((q) => ({ ...q, d: (last = Math.max(last, this.way.near(q))) }));
    this.cruise = Math.max(430, this.way.long / 10);
  }
  // for somebody who has read it already
  next(): void { this.stay = 0; this.s.host.captions.next(); }

  // true once he is there
  update(secs: number): boolean {
    const { s } = this, { captions, host } = { captions: s.host.captions, host: s.host }, calm = s.calm, stop = this.stops[0];
    this.t += secs;
    const t = this.t, up = ramp(t, 0.25, 1.3);
    if (this.stay > 0) this.stay -= secs;
    const reading = this.stay > 0 || captions.busy, to = stop?.d ?? this.way.long;
    if (stop && this.d > to - 60 && !captions.busy && t > 0.5) {
      this.stops.shift();
      host.tell(stop.line, true);
      this.stay = readTime(stop.line) * 0.72;
      for (const id of stop.drops ?? []) s.giveWay(id);
    }
    // while something is said he only drifts, and he never gets to the next place before it is over
    const want = t < 1 ? 0 : this.stay > 0 ? 7 : Math.min(this.cruise, Math.max(30, (to - this.d - (reading && stop ? 80 : 0)) * 2.6));
    this.speed += (Math.max(0, want) - this.speed) * (1 - Math.exp(-secs * 3.2));
    this.d = Math.min(this.way.long, this.d + this.speed * secs);
    this.clock += secs;
    while (this.clock >= DT) { this.clock -= DT; s.sim.idle(true); }

    const at = this.way.at(this.d), ahead = this.way.at(this.d + 40), first = this.way.at(0), face = ahead.x < at.x - 4 ? -1 : 1;
    const swing = calm ? 0 : Math.sin(t * 2.3), lift = Math.min(HANG, Math.max(0, first.y - at.y + HANG)) * up;
    const x = at.x + swing * 5 * up, y = at.y - (this.d < 200 ? lift * (1 - this.d / 200) : 0) + (calm ? 0 : Math.sin(t * 1.6) * 5 * up);
    const p = s.sim.state.player;
    Object.assign(p, { x: x - PLAYER.w / 2, y: y - PLAYER.h, vx: 0, vy: 0, facing: face, grounded: false, on: null });
    const lean = (this.speed / this.cruise) * 0.16 * face;
    s.carried(secs, { x, y, face, tilt: calm ? 0 : lean + Math.cos(t * 2.3) * 0.07, coming: calm ? 0 : 330 * (1 - ramp(t, 0, 0.42)) }, { x: at.x + (ahead.x - at.x) * (this.speed / 150) + 40 * face, y: at.y - 50 + (ahead.y - at.y) * (this.speed / 200) });
    return this.d >= this.way.long - 6 && !this.stops.length && !captions.keeping && this.stay <= 0;
  }
}
// how far the balloon lifts him before it sets off
const HANG = 46;
