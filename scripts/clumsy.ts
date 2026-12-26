// Can every room still be done by somebody slower, who jumps lower? A room that fails has a jump in it that needs near perfect play.
// node scripts/clumsy.ts <strength, like 0.92> [room-id...]
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { ROOMS } from '../src/content/rooms/index.ts';
import { MOVE } from '../src/core/sim.ts';
import { solve } from '../tests/solver.ts';
if (!isMainThread) { const { n, k } = workerData; (MOVE as any).speed *= k; (MOVE as any).jump *= 1 - (1 - k) * 0.6; const r = solve(ROOMS[n]!, 1); parentPort!.postMessage([!!r.replay, r.exhausted, r.seen, r.best]); }
else { const k = Number(process.argv[2]), only = process.argv.slice(3), q = ROOMS.map((_, i) => i).filter((i) => only.length ? only.includes(ROOMS[i]!.id) : !['nobody', 'big-wheel', 'empty-wheel', 'the-watch'].includes(ROOMS[i]!.id));
  await Promise.all(Array.from({ length: 6 }, async () => { for (let n = q.shift(); n !== undefined; n = q.shift()) { const r = await new Promise<any>((y, x) => new Worker(new URL(import.meta.url), { workerData: { n, k }, resourceLimits: { maxOldGenerationSizeMb: 5000 } }).once('message', y).once('error', x)); if (!r[0]) console.log(ROOMS[n]!.id, r[1] ? 'cannot be done' : 'not found in time'); } })); }
