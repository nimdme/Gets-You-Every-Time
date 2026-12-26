// How often does each room catch somebody who doesn't know it?
// They play perfectly but only know about a trick once it has caught them, so real people fall more often than this.
// node scripts/newcomer.ts [room-id...]
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { ROOMS } from '../src/content/rooms/index.ts';
import { Sim } from '../src/core/sim.ts';
import type { Point, RoomDef, Trap } from '../src/core/types.ts';
import { expand, solve } from '../tests/solver.ts';

const nasty = (t: Trap) => t.actions.some((a) => a.do === 'drop' || a.do === 'strike');
function play(def: RoomDef): { falls: number; tumbles: number; note: string } {
  const known = new Set<number>(), heard = new Set<string>();
  let falls = 0, tumbles = 0, bench = -1, lanterns: Point[] = [], stuck = 0;
  for (let attempt = 0; attempt < 30; attempt++) {
    // once a trick has caught them, they expect it every time
    const wary = def.traps.flatMap((t, i) => (!nasty(t) ? [t] : known.has(i) ? [{ ...t, attempts: undefined } as Trap] : []));
    const sure = def.traps.filter((t, i) => !nasty(t) || known.has(i));
    // they only float where they have to, if the room is small enough to try
    const short = def.map[0]!.length < 100 && !def.climb && !def.insideOut;
    let plan = null, room = def;
    for (const traps of [wary, sure]) {
      if (short) plan = solve({ ...def, traps, noGlide: true }, attempt, { bench, lanterns, limit: 60_000 }).replay;
      if (plan) { room = { ...def, noGlide: true }; break; }
      plan = solve({ ...def, traps }, attempt, { bench, lanterns, limit: 400_000 }).replay;
      if (plan) break;
    }
    if (!plan) return { falls, tumbles, note: `no plan on attempt ${attempt}` };
    const sim = new Sim(room, attempt, { bench, lanterns, heard }), fired = new Set<number>();
    // when the plan runs out, they are not where they thought they'd be
    for (const input of [...expand(plan), ...Array.from({ length: 240 }, () => ({ left: false, right: true, jump: false }))]) {
      sim.step(input);
      sim.state.fired.forEach((f, i) => { if (f && nasty(def.traps[i]!)) fired.add(i); });
      for (const e of sim.events) if (e.type === 'say') heard.add(e.line);
      if (sim.events.some((e) => e.type === 'tumble')) tumbles++;
      if (sim.state.status !== 'playing') break;
    }
    if (sim.state.status === 'done') return { falls, tumbles, note: '' };
    const before = known.size;
    fired.forEach((i) => known.add(i));
    if (sim.state.status === 'fallen') { falls++; bench = sim.state.bench; lanterns = [...lanterns, sim.lanternFromFall()].slice(-3); }
    // on a climb there is nothing to fall into, they just set off again
    if (known.size === before && ++stuck > 3) return { falls, tumbles, note: 'gave up' };
  }
  return { falls, tumbles, note: 'thirty tries' };
}

if (!isMainThread) parentPort!.postMessage(play(ROOMS[workerData]!));
else {
  const only = process.argv.slice(2), queue = ROOMS.map((_, i) => i).filter((i) => (only.length ? only.includes(ROOMS[i]!.id) : !ROOMS[i]!.companion && !ROOMS[i]!.endless));
  let all = 0;
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism() - 1) }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      const r = await new Promise<ReturnType<typeof play>>((ok, bad) => { const w = new Worker(new URL(import.meta.url), { workerData: i, resourceLimits: { maxOldGenerationSizeMb: 6000 } }); w.once('message', ok); w.once('error', bad); });
      all += r.falls + r.tumbles;
      console.log(`${ROOMS[i]!.chapter} ${ROOMS[i]!.id.padEnd(15)} ${String(r.falls).padStart(2)} falls ${r.tumbles ? `${r.tumbles} tumbles ` : ''}${r.note}`);
    }
  }));
  console.log(`at least ${all}`);
}
