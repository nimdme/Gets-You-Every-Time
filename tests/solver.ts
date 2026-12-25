import { Sim, type State } from '../src/core/sim.ts';
import type { Input, RoomDef } from '../src/core/types.ts';

export type Replay = [keys: string, ticks: number][];
export const toInput = (keys: string): Input => ({ left: keys.includes('L'), right: keys.includes('R'), jump: keys.includes('J') });
export const expand = (r: Replay): Input[] => r.flatMap(([k, n]) => Array.from({ length: n }, () => toInput(k)));

const cloneState = (s: State): State => ({
  ...s, player: { ...s.player }, used: [...s.used], popped: [...s.popped], fired: [...s.fired], rearm: [...s.rearm], rescue: s.rescue && { ...s.rescue }, pending: [...s.pending],
  blocks: s.blocks.map((b) => ({ ...b, tween: b.tween && { ...b.tween } })),
  balloon: { ...s.balloon, tween: s.balloon.tween && { ...s.balloon.tween } },
});
const q = (v: number, by: number) => Math.round(v / by);
/** In a very long room, only rides within sight matter. */
const REACH = 900;
const quiet = new Set(['say', 'hint', 'sign']);
function key(s: State, period: number, still: boolean, climb: boolean, long: boolean): string {
  const p = s.player;
  // In a climb only nearby rides matter, but finely enough that riding one counts as progress.
  const by = climb ? 4 : 12;
  const blocks = s.blocks.filter((b) => (long ? Math.abs(b.x - p.x) < REACH : !climb || Math.abs(b.y - p.y) + Math.abs(b.x - p.x) < 300)).map((b) => (b.dropping ? 'x' : `${climb ? b.id : ''}${q(b.x, by)},${q(b.y, by)}${b.visible ? '' : 'h'}`)).join(';');
  const wait = s.pending.filter((a) => !quiet.has(a.action.do)).map((a) => q(a.at - s.tick, 8)).join();
  return `${q(p.x, 12)},${q(p.y, 12)},${q(p.vx, 100)},${q(p.vy, 120)},${+p.grounded}${+p.held}${s.rescue ? q(s.rescue.t, 16) : ''}${still ? `s${q(p.still, 8)}` : ''}${q(p.lock, 8)}|${blocks}|${s.fired.map(Number).join('')}${s.used.map(Number).join('')}${s.popped.map((t) => +(t > s.tick)).join('')}|${period ? q(s.tick % period, 8) : ''}|${wait}|${q(s.balloon.x, 30)},${q(s.balloon.y, 30)}`;
}
/** The intended way round, in tiles, for rooms where the balloon is not simply ahead. */
export const GUIDES: Record<string, [number, number][]> = {
  'the-watch': [[16, 28], [10, 23], [16, 17.5], [24, 18], [16, 16.5], [10, 11], [16, 5.5]],
  'big-wheel': [[8, 77], [14, 74], [21, 72], [27, 70], [20, 68], [13, 66], [11, 64], [17, 61.5], [10, 55], [17, 47.5], [25, 47], [26.5, 33], [19, 32], [10, 29], [4, 26], [10, 24], [16, 22], [20, 20], [23, 18], [16, 16], [11, 12], [15, 6], [8, 6]],
  'empty-wheel': [[21, 65], [14, 62], [7, 60], [2, 58], [8, 56], [14, 54], [20, 52], [27, 50], [21, 48], [15, 46], [9, 44], [3, 43], [3, 31], [9, 30], [13, 30], [18, 28], [13, 24], [18, 18], [24, 18], [20, 16], [14, 14], [9, 12], [13, 10], [19, 8], [26, 6]],
  'one-more-ride': [[8, 31], [16, 28.5], [7, 20], [16, 10.5], [24, 10]],
  // To the shore, then across on the duck.
  nobody: [[149, 13], [183, 13]],
  runaway: [[24, 27], [20, 25], [12, 23], [4.5, 20], [4.5, 12.5], [9, 13], [15.5, 12], [21, 9], [28, 5]],
  'wrong-balloons': [[9.5, 28], [14, 26], [17, 24], [20, 22], [25, 22], [20, 19], [17, 17], [14, 15], [9.5, 15], [7, 13], [12, 7], [17, 5], [21, 5], [28, 6]],
};

/** Rough ticks still needed, from the distance to wherever the balloon is or is heading. */
const distance = (s: State, guide: [number, number][], step: number) => {
  const px = s.player.x / 30, py = s.player.y / 30;
  if (step < guide.length) {
    let sum = 0, [x, y] = [px, py];
    for (const [gx, gy] of guide.slice(step)) { sum += Math.abs(gx - x) + Math.abs(gy - y); [x, y] = [gx, gy]; }
    return ((sum + 40) * 30) / (205 / 60);
  }
  const b = s.balloon.tween ? { x: s.balloon.tween.x1, y: s.balloon.tween.y1 } : s.balloon;
  return (Math.abs(b.x - s.player.x) + 0.7 * Math.abs(b.y - s.player.y)) / (205 / 60);
};

/**
 * Best-first search over real play. Inputs only change every `hold` ticks
 * (8 ticks = 0.13 s), so a solution never depends on frame-perfect timing.
 * With no solution it visits everything reachable, which proves a dead end.
 */
export function solve(def: RoomDef, attempt: number, { hold = 8, limit = def.climb || def.map[0]!.length > 96 ? 900_000 : 300_000, greed = GUIDES[def.id] ? 4 : 1.4 } = {}) {
  const sim = new Sim(def, attempt);
  const f = def.blinks?.[0], w = def.gust;
  // A slow ferry passes the same place going out and coming back, so waiting for one needs the time as well.
  const ferry = def.loops?.reduce((n, l) => Math.max(n, l.secs), 0) ?? 0;
  const period = f ? Math.round((f.on + f.off) * 60) : w ? Math.round((w.on + w.off) * 60) : sim.room.cols > 96 ? Math.round(ferry * 60) : 0;
  const still = def.traps.some((t) => 'still' in t.when);
  const guide = GUIDES[def.id] ?? [], long = sim.room.cols > 96;
  type Node = { s: State; from: Node | null; k: string; step: number };
  const near = (s: State, g: [number, number]) => Math.abs(s.player.x / 30 - g[0]) < 2 && Math.abs(s.player.y / 30 - g[1]) < 1.6;
  const reached = (s: State, step: number) => (guide[step] && near(s, guide[step]) ? step + 1 : step);
  const open = new Map<number, Node[]>();
  let low = 0, waiting = 0;
  const push = (n: Node) => {
    const f = Math.round((n.s.tick + greed * distance(n.s, guide, n.step)) / hold);
    const list = open.get(f);
    if (list) list.push(n); else open.set(f, [n]);
    low = Math.min(low, f);
    waiting++;
  };
  push({ s: sim.state, from: null, k: '', step: 0 });
  /** In a climb there is always ground below, so reaching a fixed ledge can be kept for good. */
  let kept = 0, total = 0, best = 0, committed = false;
  const seen = new Set<string>([key(sim.state, period, still, !!def.climb, long)]);
  search: while (waiting && total + seen.size < limit) {
    while (!open.get(low)?.length) low++;
    const node = open.get(low)!.pop()!;
    waiting--;
    for (const k of ['', 'L', 'LJ', 'J', 'R', 'RJ']) {
      sim.state = cloneState(node.s);
      const input = toInput(k);
      for (let i = 0; i < hold && sim.state.status === 'playing'; i++) sim.step(input);
      const child: Node = { s: sim.state, from: node, k, step: reached(sim.state, node.step) };
      if (child.s.status === 'done') {
        const replay: Replay = [];
        for (let n: Node | null = child; n?.from; n = n.from) {
          if (replay[0]?.[0] === n.k) replay[0][1] += hold; else replay.unshift([n.k, hold]);
        }
        return { replay, exhausted: false, seen: total + seen.size, best };
      }
      if (child.s.status === 'fallen') continue;
      best = Math.max(best, child.step);
      // In a very long room a fall goes back to the last bench, so reaching one can be kept too.
      if (long && child.s.bench > node.s.bench && child.s.player.grounded && child.s.player.on === null) {
        committed = true; total += seen.size;
        open.clear(); seen.clear(); waiting = 0; low = Infinity;
        push(child);
        continue search;
      }
      if ((def.climb || long) && child.step > kept && child.s.player.grounded && child.s.player.on === null && near(child.s, guide[child.step - 1]!)) {
        kept = child.step; committed = true; total += seen.size;
        open.clear(); seen.clear(); waiting = 0; low = Infinity;
        push(child);
        continue search;
      }
      const id = `${child.step}/${key(child.s, period, still, !!def.climb, long)}`;
      if (!seen.has(id)) { seen.add(id); push(child); }
    }
  }
  return { replay: null, exhausted: !waiting && !committed, seen: total + seen.size, best };
}
