import { Sim, type State } from '../src/core/sim.ts';
import { lasts } from '../src/core/hazard.ts';
import type { Gust, Hazard, Input, Point, RoomDef } from '../src/core/types.ts';

export type Replay = [keys: string, ticks: number][];
export const toInput = (keys: string): Input => ({ left: keys.includes('L'), right: keys.includes('R'), jump: keys.includes('J') });
export const expand = (r: Replay): Input[] => r.flatMap(([k, n]) => Array.from({ length: n }, () => toInput(k)));

const cloneState = (s: State): State => ({
  ...s, player: { ...s.player }, used: [...s.used], popped: [...s.popped], drums: s.drums.map((d) => ({ ...d })), going: [...s.going], fired: [...s.fired], rearm: [...s.rearm], rescue: s.rescue && { ...s.rescue }, pending: [...s.pending],
  blocks: s.blocks.map((b) => ({ ...b, tween: b.tween && { ...b.tween } })),
  balloon: { ...s.balloon, tween: s.balloon.tween && { ...s.balloon.tween } },
});
const q = (v: number, by: number) => Math.round(v / by);
const REACH = 900;
const quiet = new Set(['say', 'hint', 'sign', 'focus', 'teach']);
// a hazard that has finished is as good as one that is waiting, and nails that are up stay up
const since = (h: Hazard, going: number, tick: number) => { const n = tick - going, all = h.look === 'nails' ? 8 : lasts(h) * 60; return going < 0 || (h.look !== 'nails' && n > all) ? '' : `h${q(Math.min(n, all), 8)}`; };
function key(s: State, period: number, still: boolean, climb: boolean, long: boolean, hazards: Hazard[], gust?: Gust): string {
  const p = s.player;
  // the wind keeps its own time, because it waits for him. Far from it, that makes no difference
  const windy = gust && (!gust.between || (p.x / 30 > gust.between[0] - 8 && p.x / 30 < gust.between[1] + 1));
  const wind = windy ? `w${q((s.tick - s.late) % Math.round((gust.on + gust.off) * 60), long ? 24 : 8)}${+s.blowing}${+s.caught}` : '';
  const by = climb ? 4 : 12;
  const blocks = s.blocks.filter((b) => (long ? Math.abs(b.x - p.x) < REACH : !climb || Math.abs(b.y - p.y) + Math.abs(b.x - p.x) < 300)).map((b) => (b.dropping ? 'x' : `${climb ? b.id : ''}${q(b.x, by)},${q(b.y, by)}${b.visible ? '' : 'h'}`)).join(';');
  const wait = s.pending.filter((a) => !quiet.has(a.action.do)).map((a) => q(a.at - s.tick, 8)).join();
  return `${wind}${q(p.x, 12)},${q(p.y, 12)},${q(p.vx, 100)},${q(p.vy, 120)},${+p.grounded}${+p.held}${+p.inside}${s.drum ?? ''}${s.drums.map((d) => +d.throws).join('')}${s.going.map((g, i) => since(hazards[i]!, g, s.tick)).join()}${s.rescue ? q(s.rescue.t, 16) : ''}${still ? `s${q(p.still, 8)}` : ''}${q(p.lock, 8)}|${blocks}|${s.fired.map(Number).join('')}${s.used.map(Number).join('')}${s.popped.map((t) => +(t > s.tick)).join('')}|${period ? q(s.tick % period, long ? 24 : 8) : ''}|${wait}|${q(s.balloon.x, 30)},${q(s.balloon.y, 30)}`;
}
// where to go, in tiles, when it isn't just towards the balloon
export const GUIDES: Record<string, [number, number][]> = {
  'the-watch': [[10.5, 13], [15.5, 7.5], [24, 9], [31, 9], [35, 11], [39.5, 6.5], [44, 10], [48, 12], [52, 15.5], [56.5, 11], [60, 8], [65.5, 8], [69.5, 9], [76, 3], [82, 8], [87, 8]],
  'big-wheel': [[8, 77], [14, 74], [21, 72], [27, 70], [20, 68], [13, 66], [11, 64], [17, 61.5], [10, 55], [17, 47.5], [25, 47], [26.5, 33], [19, 32], [10, 29], [4, 26], [10, 24], [16, 22], [20, 20], [23, 18], [16, 16], [11, 12], [15, 6], [8, 6]],
  'empty-wheel': [[21, 65], [14, 62], [7, 60], [2, 58], [8, 56], [14, 54], [20, 52], [27, 50], [21, 48], [15, 46], [9, 44], [3, 43], [3, 31], [9, 30], [13, 30], [18, 28], [13, 24], [18, 18], [24, 18], [20, 16], [14, 14], [9, 12], [13, 10], [19, 8], [26, 6]],
  'one-more-ride': [[8, 31], [16, 28.5], [7, 20], [16, 10.5], [24, 10]],
  nobody: [[140, 19], [144.5, 19], [166, 19], [172, 19], [194, 19], [199, 19], [273, 12], [277, 11.5], [285, 4], [292, 11.5], [297, 12]],
  runaway: [[24, 27], [20, 25], [12, 23], [4.5, 20], [4.5, 12.5], [9, 13], [15.5, 12], [21, 9], [28, 5]],
  'wrong-balloons': [[9.5, 28], [14, 26], [17, 24], [20, 22], [25, 22], [20, 19], [17, 17], [14, 15], [9.5, 15], [7, 13], [12, 7], [17, 5], [21, 5], [28, 6]],
};

// rough guess, in ticks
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

const CHEAP = 0.8;
// Tries real inputs, most promising first. They only change every `hold` ticks, so nothing needs perfect timing.
// If there's no way through, it ends up trying everywhere you can reach.
// Waiting for a wheel looks the same as being stuck, so push harder where there are many.
const GREED: Record<string, number> = { 'the-watch': 6 };
export function solve(def: RoomDef, attempt: number, { hold = 8, limit = def.map[0]!.length > 96 ? (def.id === 'nobody' ? 2_200_000 : 1_300_000) : def.climb || ['the-watch', 'old-bulbs'].includes(def.id) ? 900_000 : 300_000, greed = GREED[def.id] ?? (GUIDES[def.id] ? 4 : 1.4), bench = -1, lanterns = [] as Point[] } = {}) {
  const sim = new Sim(def, attempt, { bench, lanterns });
  const f = def.blinks?.[0], w = def.gust;
  // a slow ferry comes past the same spot twice, so the time matters too
  const ferry = def.loops?.reduce((n, l) => Math.max(n, l.secs), 0) ?? 0;
  const beat = Math.round((def.hazards?.find((h) => h.every)?.every ?? 0) * 60), other = f && w ? ferry * 60 : f ? Math.round((f.on + f.off) * 60) : w ? 0 : sim.room.cols > 96 ? Math.round(ferry * 60) : 0;
  // whatever comes round has to come round together
  if (beat && other && Math.max(beat, other) % Math.min(beat, other)) throw new Error(`${def.id}: hazards every ${beat} ticks do not fit into ${other}`);
  const period = Math.max(beat, other);
  const still = def.traps.some((t) => 'still' in t.when);
  const guide = GUIDES[def.id] ?? [], long = sim.room.cols > 96;
  type Node = { s: State; from: Node | null; k: string; step: number; free: number };
  const near = (s: State, g: [number, number]) => Math.abs(s.player.x / 30 - g[0]) < 2 && Math.abs(s.player.y / 30 - g[1]) < 1.6;
  const reached = (s: State, step: number) => (guide[step] && near(s, guide[step]) ? step + 1 : step);
  const open = new Map<number, Node[]>();
  let low = 0, waiting = 0;
  const push = (n: Node) => {
    const f = Math.round((n.s.tick - n.free + greed * distance(n.s, guide, n.step)) / hold);
    const list = open.get(f);
    if (list) list.push(n); else open.set(f, [n]);
    low = Math.min(low, f);
    waiting++;
  };
  // from a bench, the way there is already behind them
  const from = bench < 0 ? 0 : guide.findIndex(([x]) => x > sim.state.player.x / 30 + 1);
  push({ s: sim.state, from: null, k: '', step: from < 0 ? guide.length : from, free: 0 });
  // On a long walk, people wait for a ride and then stand on it. Try that first from every checkpoint, for less than it costs to move about.
  const patiently = (node: Node) => {
    push(node);
    if (!long) return;
    for (let t = hold, n = node; t <= (period || 960); t += hold) {
      sim.state = cloneState(n.s);
      for (let i = 0; i < hold; i++) sim.step(toInput(''));
      if (sim.state.status !== 'playing') return;
      n = { s: sim.state, from: n, k: '', step: reached(sim.state, n.step), free: node.free + t * CHEAP };
      if (t % (hold * 3) === 0) push(n);
    }
  };
  // you can't lose a ledge for good in a climb, so keep the ones we've reached
  let kept = 0, total = 0, best = 0, committed = false;
  const seen = new Set<string>([key(sim.state, period, still, !!def.climb, long, def.hazards ?? [], w)]);
  search: while (waiting && total + seen.size < limit) {
    while (!open.get(low)?.length) low++;
    const node = open.get(low)!.pop()!;
    waiting--;
    for (const k of ['', 'L', 'LJ', 'J', 'R', 'RJ']) {
      sim.state = cloneState(node.s);
      const input = toInput(k);
      for (let i = 0; i < hold && sim.state.status === 'playing'; i++) sim.step(input);
      const child: Node = { s: sim.state, from: node, k, step: reached(sim.state, node.step), free: node.free };
      if (child.s.status === 'done') {
        const replay: Replay = [];
        for (let n: Node | null = child; n?.from; n = n.from) {
          if (replay[0]?.[0] === n.k) replay[0][1] += hold; else replay.unshift([n.k, hold]);
        }
        return { replay, exhausted: false, seen: total + seen.size, best };
      }
      if (child.s.status === 'fallen') continue;
      best = Math.max(best, child.step);
      // same for benches, you go back to the last one
      if (long && child.s.bench > node.s.bench && child.s.player.grounded && child.s.player.on === null) {
        committed = true; total += seen.size;
        open.clear(); seen.clear(); waiting = 0; low = Infinity;
        patiently(child);
        continue search;
      }
      // on a long walk the guide may also be a ride
      if ((def.climb || long) && child.step > kept && child.s.player.grounded && (long || child.s.player.on === null) && near(child.s, guide[child.step - 1]!)) {
        kept = child.step; committed = true; total += seen.size;
        open.clear(); seen.clear(); waiting = 0; low = Infinity;
        patiently(child);
        continue search;
      }
      const id = `${child.step}/${key(child.s, period, still, !!def.climb, long, def.hazards ?? [], w)}`;
      if (!seen.has(id)) { seen.add(id); push(child); }
    }
  }
  return { replay: null, exhausted: !waiting && !committed, seen: total + seen.size, best };
}
