import { parseRoom, TILE, type ParsedRoom } from './room.ts';
import { LAMP, lasts, spotOf, type Spot } from './hazard.ts';
import type { Action, Hazard, Input, Loop, Orbit, Point, RoomDef, Skin } from './types.ts';

// Fixed 60 ticks a second and nothing random, so the same inputs always play out the same way.
// The replays and the solver depend on that.
export const DT = 1 / 60;
export const PLAYER = { w: 18, h: 28 };
export const MOVE = {
  speed: 205, groundAccel: 1500, groundStop: 2200, airAccel: 1150,
  gravity: 1500, maxFall: 760, jump: 520, jumpCut: 0.45,
  coyote: 6, buffer: 7,
  glide: 105, lantern: 500,
};
const LANTERN = { w: 34, h: 38 };
// px
const STEADY = 135;
const DECOY = { w: 32, h: 38, vy: -560, back: 150 };
// only keep the last few, or the room fills up with lights
export const MAX_LANTERNS = 3;
/** caught this often in one room, and its surprises stop, so everybody gets to see how the story goes on */
export const ENOUGH = 6;
// seconds. Somebody who jumps just as the wind gets up could not have known
const SPARED = 0.3;
// ticks
export const HANG = 26;
const BALLOON = { w: 26, h: 34 };

export interface Block {
  id: string; x: number; y: number; w: number; h: number;
  solid: boolean; visible: boolean; ghost: boolean; dropping: boolean; vy: number;
  tween: null | { x0: number; y0: number; x1: number; y1: number; t: number; n: number };
}
interface Player {
  x: number; y: number; vx: number; vy: number;
  grounded: boolean; on: string | null; facing: 1 | -1;
  coyote: number; buffer: number; jumping: boolean; held: boolean; lock: number;
  gliding: boolean;
  // the coat is inside out
  inside: boolean;
  safeY: number; lostX: number;
  standX: number; standY: number;
  perch: string | null; perchX: number;
  // ticks
  still: number;
}
interface Balloon { x: number; y: number; tween: Block['tween'] }

export type SimEvent =
  | { type: 'jump' } | { type: 'land'; speed: number } | { type: 'fall' } | { type: 'done' }
  | { type: 'drop'; block: string } | { type: 'slide'; block: string }
  | { type: 'spring'; block: string } | { type: 'shove' } | { type: 'balloon' }
  | { type: 'sign'; sign: string; text: string } | { type: 'say'; line: string; wait: boolean }
  | { type: 'focus'; block: string; line: string } | { type: 'teach' }
  | { type: 'drum'; block: string; throws: boolean } | { type: 'turn'; block: string } | { type: 'coat'; inside: boolean }
  | { type: 'hint'; text: string } | { type: 'glide' } | { type: 'pop'; index: number }
  | { type: 'strike'; look: Hazard['look'] } | { type: 'struck'; look: Hazard['look']; index: number }
  | { type: 'caught' } | { type: 'tumble'; tiles: number } | { type: 'wrap'; by: number } | { type: 'lantern'; index: number } | { type: 'bench'; index: number };

export interface State {
  tick: number;
  /** no surprises before this tick */
  hush: number;
  // ticks the wind has waited for him to land, whether it is blowing, and whether it has hold of him
  late: number;
  blowing: boolean;
  caught: boolean;
  player: Player;
  blocks: Block[];
  drums: { block: string; skin: Skin; throws: boolean }[];
  // the tick each hazard set off on, or -1
  going: number[];
  // the one he is standing on
  drum: string | null;
  balloon: Balloon;
  used: boolean[];
  // the tick each one comes back on
  popped: number[];
  bench: number;
  fired: boolean[];
  // the tick each trap can fire again on
  rearm: number[];
  rescue: null | { t: number; n: number; x: number; y: number; tx: number; ty: number };
  pending: { at: number; action: Action }[];
  stay: string | null;
  status: 'playing' | 'fallen' | 'done';
}

const ticks = (secs: number) => Math.max(0, Math.round(secs / DT));
const ease = (t: number) => t * t * (3 - 2 * t);
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(v + by, to) : Math.max(v - by, to));
const hits = (ax: number, ay: number, aw: number, ah: number, b: { x: number; y: number; w: number; h: number }) =>
  ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;

// 0 is the top, clockwise
export function orbitAngle(o: Orbit, tick: number): number {
  let turn = tick / ticks(o.secs);
  // most of a step is standing still, then a quick move
  if (o.ticks) { const step = turn * o.ticks, n = Math.floor(step); turn = (n + ease(Math.max(0, Math.min(1, (step - n - 0.62) / 0.38)))) / o.ticks; }
  return 2 * Math.PI * ((o.back ? -turn : turn) + (o.phase ?? 0));
}

export class Sim {
  readonly def: RoomDef;
  readonly attempt: number;
  readonly room: ParsedRoom;
  readonly lanterns: Point[];
  readonly net: boolean;
  private readonly heard?: ReadonlySet<string>;
  private readonly loops: (Loop & { x: number; y: number })[];
  state: State;
  events: SimEvent[] = [];

  // heard: the lines he has been told already. Without it, nothing waits for the story
  constructor(def: RoomDef, attempt = 0, { lanterns = [], bench = -1, net = false, heard }: { lanterns?: Point[]; bench?: number; net?: boolean; heard?: ReadonlySet<string> } = {}) {
    const room = parseRoom(def);
    const start = def.benches?.[bench] ?? room.start;
    this.def = def;
    this.attempt = attempt;
    this.room = room;
    this.lanterns = lanterns;
    this.net = net;
    this.heard = heard;
    const block = (b: { id: string; x: number; y: number; w: number; h: number }, ghost: boolean): Block => {
      const visible = !def.hidden?.includes(b.id);
      return {
        id: b.id, x: b.x * TILE, y: b.y * TILE, w: b.w * TILE, h: b.h * TILE,
        solid: visible && !ghost && !def.unreal?.includes(b.id), visible, ghost, dropping: false, vy: 0, tween: null,
      };
    };
    this.state = {
      tick: 0,
      hush: 0,
      late: 0, blowing: false, caught: false,
      player: {
        x: start.x * TILE + (TILE - PLAYER.w) / 2, y: (start.y + 1) * TILE - PLAYER.h,
        vx: 0, vy: 0, grounded: true, on: null, facing: 1, coyote: 0, buffer: 0, jumping: false, held: false, lock: 0,
        gliding: false, inside: this.insideAt(start.x + 0.5), safeY: (start.y + 1) * TILE, lostX: start.x * TILE, standX: start.x * TILE, standY: (start.y + 1) * TILE, perch: null, perchX: 0, still: 0,
      },
      blocks: [...room.blocks.map((b) => block(b, false)), ...(def.props ?? []).map((p) => block(p, true))],
      drums: (def.drums ?? []).map(({ block, skin, throws }) => ({ block, skin, throws })),
      going: (def.hazards ?? []).map(() => -1),
      drum: null,
      balloon: { x: room.balloon.x * TILE + 2, y: room.balloon.y * TILE - 8, tween: null },
      used: lanterns.map(() => false),
      popped: (def.decoys ?? []).map(() => 0),
      bench: def.benches?.[bench] ? bench : -1,
      fired: def.traps.map(() => false),
      rearm: def.traps.map(() => 0),
      rescue: null,
      pending: [],
      stay: null,
      status: 'playing',
    };
    // he has been through the dark that set in before this bench. It would only hide the screen when he comes back
    if (this.state.bench >= 0) def.traps.forEach((t, i) => {
      if ('enter' in t.when && t.when.enter.x < start.x + 1 && t.actions.some((a) => a.do === 'strike' && def.hazards?.find((h) => h.id === a.hazard)?.look === 'dark')) this.state.fired[i] = true;
    });
    this.loops = (def.loops ?? []).map((l) => {
      const b = this.state.blocks.find((x) => x.id === l.block)!;
      return { ...l, x: b.x, y: b.y };
    });
    for (const b of this.state.blocks) Object.assign(b, this.pathAt(b, 0));
    this.blinkBlocks();
    const first = def.opening?.[attempt];
    if (first) this.hush(first);
  }
  // the first time an important line is said, nothing jumps out at him until it has been read
  private hush(line: string): void {
    const secs = this.def.hush?.[line], s = this.state;
    if (secs && this.heard && !this.heard.has(line)) s.hush = Math.max(s.tick, s.hush) + ticks(secs);
  }

  step(input: Input): void {
    this.events = [];
    const s = this.state;
    if (s.status !== 'playing') return;
    s.tick++;
    const due = s.pending.filter((p) => p.at <= s.tick);
    s.pending = s.pending.filter((p) => p.at > s.tick);
    for (const p of due) this.act(p.action);
    this.blinkBlocks();
    for (const b of s.blocks) this.moveBlock(b);
    if (s.rescue) { this.carry(); this.moveBalloon(); return; }
    this.blow();
    this.movePlayer(s.stay ? { left: false, right: false, jump: false } : input);
    if (s.stay) this.keepOn(s.stay);
    if (this.def.endless) this.wrapAround();
    if (this.state.player.y + PLAYER.h <= this.state.player.safeY + 4) this.state.player.lostX = this.state.player.x;
    this.beat();
    this.touchLights();
    this.runTraps();
    this.moveBalloon();
    if (this.struck()) return;

    const p = s.player;
    const perch = this.def.companion ? s.blocks.find((b) => b.id === p.perch && b.solid && !b.dropping) : undefined;
    const drop = this.def.companion ? (perch ? 3.2 : 2.6) : this.net && this.def.climb ? 7 : Infinity, floor = perch?.y ?? p.standY;
    if (p.y + PLAYER.h > floor + drop * TILE && s.status === 'playing' && !(this.def.companion && this.onward(floor))) {
      const tx = perch ? Math.max(perch.x + 14, Math.min(p.perchX, perch.x + perch.w - PLAYER.w - 14)) : this.inland(p.standX, p.standY), ty = floor - PLAYER.h;
      s.rescue = { t: 0, n: 68 + Math.min(40, Math.round(Math.hypot(tx - p.x, ty - p.y) / 9)), x: p.x, y: p.y, tx, ty };
      this.events.push({ type: 'caught' });
      return;
    }
    if (s.status === 'playing' && p.y > this.room.rows * TILE + 30) {
      s.status = 'fallen';
      this.events.push({ type: 'fall' });
    } else if (s.status === 'playing' && !this.def.endless && !s.balloon.tween && hits(p.x, p.y, PLAYER.w, PLAYER.h, { ...s.balloon, ...BALLOON })) {
      // no catching it mid-flight, or you could grab it as it runs past you
      s.status = 'done';
      this.events.push({ type: 'done' });
    }
  }

  // is there something further on, not too far down, that he can still land on? Then he is not falling, he is on his way
  private onward(floor: number): boolean {
    const { player: p, blocks } = this.state, foot = p.y + PLAYER.h, { solid, cols, rows } = this.room;
    const lands = (l: number, r: number, y: number) => l > p.standX && y >= foot && y <= floor + 7 * TILE && r > p.x && l - p.x - PLAYER.w < (y - foot) * 1.5;
    if (blocks.some((b) => b.solid && b.visible && !b.dropping && lands(b.x, b.x + b.w, b.y))) return true;
    for (let y = Math.ceil(foot / TILE); y < rows; y++) for (let x = Math.floor(p.x / TILE); x < cols; x++) if (solid[y]![x] && !solid[y - 1]?.[x] && !solid[y]![x - 1] && lands(x * TILE, (x + 1) * TILE, y * TILE)) return true;
    return false;
  }
  spot(i: number, tick = this.state.tick): Spot | null {
    const h = this.def.hazards![i]!, from = this.state.going[i]!;
    return spotOf(h, h.every ? ((tick * DT + (h.phase ?? 0) * h.every) % h.every) : from < 0 ? null : (tick - from) * DT * (h.look === 'roller' && this.attempt >= ENOUGH ? 0.65 : 1));
  }
  // beside a bench, or a light from an earlier fall
  lit(x: number, y: number): boolean {
    const near = (px: number, py: number) => Math.abs(px - x) < LAMP * TILE && Math.abs(py - y) < 4 * TILE;
    return !!this.def.benches?.some((b) => near((b.x + 0.5) * TILE, (b.y + 1) * TILE)) || this.lanterns.some((l) => near(l.x, l.y));
  }
  private struck(): boolean {
    const s = this.state, p = s.player;
    for (const [i, h] of (this.def.hazards ?? []).entries()) {
      const at = this.spot(i);
      // a little smaller than he looks
      if (!at?.hurts || !hits(p.x + 3, p.y + 3, PLAYER.w - 6, PLAYER.h - 5, { x: at.x * TILE, y: at.y * TILE, w: at.w * TILE, h: at.h * TILE })) continue;
      if (h.look === 'dark' && this.lit(p.x + PLAYER.w / 2, p.y + PLAYER.h)) continue;
      s.status = 'fallen';
      this.events.push({ type: 'struck', look: h.look, index: i }, { type: 'fall' });
      return true;
    }
    return false;
  }

  // After he has been knocked over, everything else carries on for a moment. Only for show.
  // anyway: also while he is carried over it
  idle(anyway = false): void {
    if (this.state.status !== 'fallen' && !anyway) return;
    this.state.tick++;
    this.blinkBlocks();
    for (const b of this.state.blocks) this.moveBlock(b);
  }

  private insideAt(tile: number): boolean { return !!this.def.insideOut?.some(([from, to]) => tile >= from && tile < to); }
  private beat(): void {
    const s = this.state, p = s.player, on = p.grounded ? s.drums.find((d) => d.block === p.on) : undefined, was = s.drum;
    s.drum = on?.block ?? null;
    if (!on || was === on.block) return;
    const drum = this.def.drums!.find((d) => d.block === on.block)!;
    this.events.push({ type: 'drum', block: on.block, throws: on.throws });
    const throwUp: Action = { do: 'spring', block: on.block, vy: drum.vy ?? -900 };
    if (on.throws) { if (drum.quick) this.act(throwUp); else s.pending.push({ at: s.tick + ticks(0.12), action: throwUp }); }
    if (drum.fickle) on.throws = !on.throws;
  }
  private keepOn(id: string): void {
    const p = this.state.player, b = this.state.blocks.find((x) => x.id === id)!, x = Math.max(b.x + 2, Math.min(p.x, b.x + b.w - PLAYER.w - 2));
    if (x !== p.x) { p.x = x; p.vx = 0; }
  }
  private carry(): void {
    const s = this.state, r = s.rescue!, p = s.player;
    r.t++;
    const k = Math.max(0, (r.t - HANG) / (r.n - HANG)), up = ease(Math.min(1, k / 0.62)), over = ease(Math.max(0, (k - 0.4) / 0.6)), down = ease(Math.max(0, (k - 0.72) / 0.28));
    p.x = r.x + (r.tx - r.x) * over;
    p.y = r.y + (r.ty - 20 - r.y) * up + 18 * down;
    Object.assign(p, { vx: 0, vy: 0, gliding: false, grounded: false, on: null, still: 0 });
    if (r.t >= r.n) { s.rescue = null; p.safeY = r.ty + PLAYER.h; }
  }
  private inland(x: number, foot: number): number {
    const row = this.room.solid[Math.round(foot / TILE)], above = this.room.solid[Math.round(foot / TILE) - 1];
    for (let by = 0; by <= 48; by += 4) for (const at of [x - by, x + by]) {
      let ok = at >= 0;
      for (let c = Math.floor((at - 18) / TILE); c <= Math.floor((at + PLAYER.w + 18) / TILE); c++) ok &&= !!row?.[c] && !above?.[c];
      if (ok) return at;
    }
    return x;
  }
  // the room repeats every 32 tiles
  private wrapAround(): void {
    const p = this.state.player, span = 32 * TILE, mid = (this.room.cols * TILE) / 2;
    const by = p.x > mid + span / 2 ? -span : p.x < mid - span / 2 ? span : 0;
    if (by) { p.x += by; p.standX += by; this.events.push({ type: 'wrap', by }); }
  }

  private solidAt(x: number, y: number): { x: number; y: number; w: number; h: number; id: string | null } | null {
    const x0 = Math.floor(x / TILE), x1 = Math.ceil((x + PLAYER.w) / TILE);
    const y0 = Math.max(0, Math.floor(y / TILE)), y1 = Math.min(this.room.rows, Math.ceil((y + PLAYER.h) / TILE));
    for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
      if (this.room.solid[ty]![tx]) return { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE, id: null };
    }
    for (const b of this.state.blocks) if (b.solid && hits(x, y, PLAYER.w, PLAYER.h, b)) return b;
    return null;
  }

  private loopAt(id: string, tick: number): { x: number; y: number } | null {
    const l = this.loops.find((x) => x.block === id);
    if (!l) return null;
    const k = (1 - Math.cos(2 * Math.PI * (tick / ticks(l.secs) + (l.phase ?? 0)))) / 2;
    return { x: l.x + l.dx * TILE * k, y: l.y + l.dy * TILE * k + (l.arc ?? 0) * TILE * 4 * k * (1 - k) };
  }

  private pathAt(b: Block, tick: number): { x: number; y: number } | null {
    const o = this.def.orbits?.find((x) => x.block === b.id);
    if (o) {
      const a = orbitAngle(o, tick);
      return { x: (o.x + Math.sin(a) * o.r) * TILE - b.w / 2, y: (o.y - Math.cos(a) * o.r) * TILE };
    }
    const belt = this.def.belts?.find((x) => x.blocks.includes(b.id));
    if (!belt) return this.loopAt(b.id, tick);
    const span = (belt.to - belt.from) * TILE, start = this.room.blocks.find((x) => x.id === b.id)!;
    const along = (start.x - belt.from) * TILE + belt.speed * TILE * DT * tick;
    return { x: belt.from * TILE + (((along % span) + span) % span), y: start.y * TILE };
  }

  // is it there right now, and for how many more ticks
  blinkAt(id: string): { on: boolean; left: number } | null {
    const f = this.def.blinks?.find((x) => x.block === id);
    if (!f) return null;
    const b = this.state.blocks.find((x) => x.id === id)!;
    if (this.lanterns.some((l) => Math.hypot(l.x - b.x - b.w / 2, l.y - b.y) < STEADY)) return { on: true, left: Infinity };
    const on = ticks(f.on), all = on + ticks(f.off), t = (this.state.tick + Math.round((f.phase ?? 0) * all)) % all;
    return t < on ? { on: true, left: on - t } : { on: false, left: all - t };
  }
  private blinkBlocks(): void {
    for (const f of this.def.blinks ?? []) {
      const b = this.state.blocks.find((x) => x.id === f.block)!;
      if (!b.dropping) b.visible = b.solid = this.blinkAt(f.block)!.on;
    }
  }

  private touchLights(): void {
    const s = this.state, p = s.player;
    if (!p.grounded) this.lanterns.forEach((l, i) => {
      if (s.used[i] || !hits(p.x, p.y, PLAYER.w, PLAYER.h, { x: l.x - LANTERN.w / 2, y: l.y - LANTERN.h / 2, ...LANTERN })) return;
      // it only ever helps: it never slows a throw, and never lifts him into nails
      const board = this.def.hazards?.find((h) => h.down && p.x / TILE > h.x - 3 && p.x / TILE < h.x + h.w! + 3 && h.y * TILE < p.y);
      const lift = Math.min(MOVE.lantern, board ? Math.sqrt(2 * MOVE.gravity * Math.max(0, p.y - (board.y + 1) * TILE)) : Infinity);
      if (p.vy < -lift) return;
      s.used[i] = true;
      Object.assign(p, { vy: -lift, jumping: false, coyote: 0 });
      this.events.push({ type: 'lantern', index: i });
    });
    this.def.decoys?.forEach((d, i) => {
      if (s.popped[i]! > s.tick || !hits(p.x, p.y, PLAYER.w, PLAYER.h, { x: (d.x + 0.5) * TILE - DECOY.w / 2, y: (d.y + 0.5) * TILE - DECOY.h / 2, w: DECOY.w, h: DECOY.h })) return;
      s.popped[i] = s.tick + DECOY.back;
      Object.assign(p, { vy: DECOY.vy, jumping: false, coyote: 0, grounded: false, on: null });
      this.events.push({ type: 'pop', index: i });
    });
    this.def.benches?.forEach((b, i) => {
      if (i <= s.bench || !p.grounded || Math.abs(p.x + PLAYER.w / 2 - (b.x + 0.5) * TILE) > TILE || Math.abs(p.y + PLAYER.h - (b.y + 1) * TILE) > 4) return;
      s.bench = i;
      this.events.push({ type: 'bench', index: i });
    });
  }

  lanternFromFall(): Point {
    const p = this.state.player;
    const at = { x: Math.max(TILE, Math.min(p.lostX + PLAYER.w / 2, this.room.cols * TILE - TILE)), y: p.safeY - 56 };
    while (at.y > TILE && this.room.solid[Math.floor(at.y / TILE)]?.[Math.floor(at.x / TILE)]) at.y -= TILE;
    return at;
  }

  private moveBlock(b: Block): void {
    if (b.dropping) {
      b.vy += 1700 * DT;
      b.y += b.vy * DT;
      return;
    }
    let to: { x: number; y: number } | null = this.pathAt(b, this.state.tick);
    if (b.tween) {
      const t = b.tween;
      t.t++;
      const k = ease(t.t / t.n);
      to = { x: t.x0 + (t.x1 - t.x0) * k, y: t.y0 + (t.y1 - t.y0) * k };
      if (t.t >= t.n) b.tween = null;
    }
    if (!to) return;
    const dx = to.x - b.x, dy = to.y - b.y;
    b.x = to.x;
    b.y = to.y;
    if (Math.abs(dx) > TILE) return; // it just jumped back to the start, don't drag the player along
    if (!b.solid) return;
    const p = this.state.player;
    if (p.grounded && p.on === b.id) {
      if (!this.solidAt(p.x + dx, p.y + dy)) { p.x += dx; p.y += dy; } else p.y = b.y - PLAYER.h;
    } else if (hits(p.x, p.y, PLAYER.w, PLAYER.h, b)) {
      if (Math.abs(dx) >= Math.abs(dy)) p.x = dx < 0 ? b.x - PLAYER.w : b.x + b.w;
      else p.y = dy < 0 ? b.y - PLAYER.h : b.y + b.h;
      // squashed against a wall, so pop them out on top
      if (this.solidAt(p.x, p.y)) { p.y = b.y - PLAYER.h; p.vy = 0; }
    }
  }

  // is it blowing right now, and for how many more ticks
  gustAt(): { on: boolean; left: number } {
    const g = this.def.gust;
    const at = this.state.player.x / TILE;
    if (!g || (g.between && (at < g.between[0] || at > g.between[1]))) return { on: false, left: Infinity };
    const off = ticks(g.off), all = off + ticks(g.on), t = (this.state.tick - this.state.late) % all;
    return t < off ? { on: false, left: off - t } : this.state.blowing ? { on: true, left: all - t } : { on: false, left: 0 };
  }
  // A gust never gets up while he is in the air: it waits until his feet are down. So whoever sets off in the calm gets across
  private blow(): void {
    const g = this.def.gust, s = this.state;
    if (!g) return;
    const at = s.player.x / TILE, off = ticks(g.off), age = ((s.tick - s.late) % (off + ticks(g.on))) - off;
    const due = age >= 0 && !(g.between && (at < g.between[0] || at > g.between[1]));
    if (s.player.grounded) { s.blowing = due; s.caught = due && age >= ticks(SPARED); }
    else if (!due) s.blowing = s.caught = false;
    else if (!s.blowing) s.late++;
  }

  private movePlayer(input: Input): void {
    const p = this.state.player;
    if (p.grounded) {
      const inside = this.insideAt((p.x + PLAYER.w / 2) / TILE);
      if (inside !== p.inside) { p.inside = inside; this.events.push({ type: 'coat', inside }); }
    }
    const dir = p.lock > 0 ? 0 : Number(input.right) - Number(input.left);
    if (dir) p.facing = dir > 0 ? 1 : -1;
    if (p.lock > 0) p.lock--;
    else {
      const accel = p.grounded ? (dir ? MOVE.groundAccel : MOVE.groundStop) : MOVE.airAccel;
      const wind = p.grounded || !this.state.caught ? 0 : this.def.gust!.dir * (p.gliding ? 215 : 60);
      p.vx = approach(p.vx, dir * MOVE.speed + wind, accel * DT);
    }

    p.buffer = input.jump && !p.held ? MOVE.buffer : Math.max(0, p.buffer - 1);
    p.held = input.jump;
    p.coyote = p.grounded ? MOVE.coyote : Math.max(0, p.coyote - 1);
    if (p.buffer > 0 && p.coyote > 0 && p.lock === 0) {
      p.vy = -MOVE.jump;
      p.buffer = 0;
      p.coyote = 0;
      p.grounded = false;
      p.jumping = true;
      this.events.push({ type: 'jump' });
    }
    if (p.jumping && !input.jump && p.vy < 0) { p.vy *= MOVE.jumpCut; p.jumping = false; }
    if (p.vy >= 0) p.jumping = false;
    p.vy = Math.min(p.vy + MOVE.gravity * DT, MOVE.maxFall);

    // wait a moment after a new press, they might just want to jump again
    const open = (p.inside ? !input.jump : input.jump) && p.buffer === 0 && !p.grounded && p.lock === 0 && !this.def.noGlide;
    const wind = open && this.def.winds?.find((w) => hits(p.x, p.y, PLAYER.w, PLAYER.h, { x: w.x * TILE, y: w.y * TILE, w: w.w * TILE, h: w.h * TILE }));
    const was = p.gliding;
    p.gliding = open && (p.vy > 0 || !!wind);
    if (wind) p.vy = approach(p.vy, -(wind.speed ?? 250), 3200 * DT);
    else if (p.gliding && p.vy > MOVE.glide) p.vy = approach(p.vy, MOVE.glide, 4200 * DT);
    if (p.gliding && !was) this.events.push({ type: 'glide' });

    p.x += p.vx * DT;
    let hit = this.solidAt(p.x, p.y);
    if (hit) { p.x = p.vx > 0 ? hit.x - PLAYER.w : hit.x + hit.w; p.vx = 0; }
    p.x = Math.max(0, Math.min(p.x, this.room.cols * TILE - PLAYER.w));

    const wasGrounded = p.grounded, speed = p.vy;
    p.y += p.vy * DT;
    p.grounded = false;
    p.on = null;
    hit = this.solidAt(p.x, p.y);
    if (hit) {
      if (p.vy >= 0) {
        p.y = hit.y - PLAYER.h;
        p.grounded = true;
        p.on = hit.id;
        p.gliding = false;
        const fell = (hit.y - p.safeY) / TILE;
        if (!wasGrounded && this.def.climb && fell > 9) this.events.push({ type: 'tumble', tiles: fell });
        p.safeY = hit.y;
        if (hit.id === null) { p.standX = Math.max(hit.x - PLAYER.w / 2, Math.min(p.x, hit.x + TILE - PLAYER.w / 2)); p.standY = hit.y; p.perch = null; }
        else if (this.def.companion && !this.pathAt(hit as Block, 0) && !(hit as Block).tween) { p.perch = hit.id; p.perchX = p.x; }
        if (!wasGrounded) this.events.push({ type: 'land', speed });
      } else p.y = hit.y + hit.h;
      p.vy = 0;
    }
    p.still = p.grounded && !input.left && !input.right && !input.jump && Math.abs(p.vx) < 1 ? p.still + 1 : 0;
  }

  private runTraps(): void {
    const s = this.state, p = s.player;
    this.def.traps.forEach((trap, i) => {
      if (s.fired[i] && !trap.repeat) return;
      const { min = 0, max = Infinity, of = 1, is = 0 } = trap.attempts ?? {};
      if (trap.trick && this.attempt >= ENOUGH) return;
      if (this.attempt < min || this.attempt > max || this.attempt % of !== is) return;
      const w = trap.when;
      const now = 'enter' in w
        ? hits(p.x, p.y, PLAYER.w, PLAYER.h, { x: w.enter.x * TILE, y: w.enter.y * TILE, w: w.enter.w * TILE, h: w.enter.h * TILE })
        : 'landOn' in w ? p.grounded && p.on === w.landOn
        : 'still' in w ? p.still >= ticks(w.still) : s.tick >= ticks(w.after);
      if (s.fired[i]) {
        if (!now && s.tick >= s.rearm[i]!) s.fired[i] = false;
        return;
      }
      if (!now) return;
      if (trap.trick && s.tick < s.hush) { s.fired[i] = !trap.repeat; return; }
      if (trap.away) {
        const b = s.blocks.find((x) => x.id === trap.away)!, home = this.homeOf(b);
        if (b.tween || p.on === b.id || (Math.abs(b.x - home.x) < 1 && Math.abs(b.y - home.y) < 1)) return;
      }
      s.fired[i] = true;
      s.rearm[i] = s.tick + ticks(trap.repeat ?? 0);
      for (const action of trap.actions) {
        if (action.delay) s.pending.push({ at: s.tick + ticks(action.delay), action });
        else this.act(action);
      }
    });
  }

  private homeOf(b: Block): Point {
    const from = this.room.blocks.find((x) => x.id === b.id) ?? this.def.props!.find((x) => x.id === b.id)!;
    return { x: from.x * TILE, y: from.y * TILE };
  }

  private act(a: Action): void {
    const s = this.state;
    const b = 'block' in a ? s.blocks.find((x) => x.id === a.block)! : null;
    switch (a.do) {
      case 'drop':
        b!.dropping = true; b!.solid = false; b!.tween = null; this.events.push({ type: 'drop', block: a.block });
        if (a.back) s.pending.push({ at: s.tick + ticks(a.back), action: { do: 'mend', block: a.block } });
        break;
      case 'mend': {
        const home = this.homeOf(b!);
        // not while he is in the way
        if (hits(s.player.x, s.player.y, PLAYER.w, PLAYER.h, { ...home, w: b!.w, h: b!.h })) { s.pending.push({ at: s.tick + 6, action: a }); break; }
        Object.assign(b!, { ...home, vy: 0, dropping: false, solid: true });
        break;
      }
      case 'move':
        b!.tween = { x0: b!.x, y0: b!.y, x1: b!.x + a.dx * TILE, y1: b!.y + a.dy * TILE, t: 0, n: Math.max(1, ticks(a.secs)) };
        this.events.push({ type: 'slide', block: a.block });
        break;
      case 'send': {
        const home = this.homeOf(b!), to = { x: home.x + a.dx * TILE, y: home.y + a.dy * TILE };
        if (Math.abs(b!.x - to.x) < 1 && Math.abs(b!.y - to.y) < 1) break;
        b!.tween = { x0: b!.x, y0: b!.y, x1: to.x, y1: to.y, t: 0, n: Math.max(1, ticks(a.secs)) };
        this.events.push({ type: 'slide', block: a.block });
        break;
      }
      case 'show': b!.visible = true; b!.solid = !b!.ghost; break;
      case 'hide': b!.visible = false; b!.solid = false; break;
      case 'stay': s.stay = a.block; s.player.buffer = 0; break;
      case 'finish':
        if (!s.player.grounded) { s.pending.push({ at: s.tick + 1, action: a }); break; }
        s.status = 'done'; this.events.push({ type: 'done' }); break;
      case 'turn': s.drums.find((d) => d.block === a.block)!.skin = a.skin; this.events.push({ type: 'turn', block: a.block }); break;
      case 'strike': {
        const i = this.def.hazards!.findIndex((h) => h.id === a.hazard), from = s.going[i]!;
        if (from >= 0 && (s.tick - from) * DT <= lasts(this.def.hazards![i]!)) break;
        s.going[i] = s.tick;
        this.events.push({ type: 'strike', look: this.def.hazards![i]!.look });
        break;
      }
      case 'spring':
        if (s.player.on === a.block) { s.player.vy = a.vy; s.player.grounded = false; s.player.on = null; s.player.coyote = 0; s.player.jumping = false; }
        this.events.push({ type: 'spring', block: a.block });
        break;
      case 'shove':
        Object.assign(s.player, { vx: a.vx, vy: a.vy, lock: ticks(a.lock), grounded: false, on: null, coyote: 0, jumping: false });
        this.events.push({ type: 'shove' });
        break;
      case 'balloon':
        s.balloon.tween = { x0: s.balloon.x, y0: s.balloon.y, x1: a.x * TILE + 2, y1: a.y * TILE - 8, t: 0, n: Math.max(1, ticks(a.secs)) };
        this.events.push({ type: 'balloon' });
        break;
      case 'sign': this.events.push({ type: 'sign', sign: a.sign, text: a.text }); break;
      case 'hint': this.events.push({ type: 'hint', text: a.text }); break;
      case 'focus': this.events.push({ type: 'focus', block: a.block, line: a.line }); break;
      case 'teach': this.events.push({ type: 'teach' }); break;
      case 'say': this.hush(a.line); this.events.push({ type: 'say', line: a.line, wait: !!a.wait }); break;
    }
  }

  private moveBalloon(): void {
    const b = this.state.balloon, t = b.tween;
    if (!t) return;
    t.t++;
    const k = ease(t.t / t.n);
    b.x = t.x0 + (t.x1 - t.x0) * k;
    b.y = t.y0 + (t.y1 - t.y0) * k;
    if (t.t >= t.n) b.tween = null;
  }
}
