// Finds a way through every room and saves it for the tests.
// Run `pnpm solve` whenever a room or the movement changes. `pnpm solve <room-id...>` does only those.
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { ROOMS } from '../src/content/rooms/index.ts';
import { solve, type Replay } from '../tests/solver.ts';

type Result = ReturnType<typeof solve>;
if (!isMainThread) {
  parentPort!.postMessage(solve(ROOMS[workerData.room]!, workerData.attempt));
} else {
  const run = (room: number, attempt: number) => new Promise<Result>((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { room, attempt }, resourceLimits: { maxOldGenerationSizeMb: 6000 } });
    w.once('message', ok);
    w.once('error', bad);
  });
  // you can't avoid the fall on the very first try, so solve the second one
  const only = process.argv.slice(2);
  const jobs = ROOMS.flatMap((r, i) => {
    const attempt = r.id === 'first-step' ? 1 : 0;
    // tricks that move from one try to the next need a way through on both
    const turns = r.traps.some((t) => t.attempts?.of);
    return [{ id: r.id, room: i, attempt }, ...(turns ? [{ id: `${r.id}/1`, room: i, attempt: 1 }] : [])];
  });
  const file = new URL('../tests/replays.json', import.meta.url);
  const out: Record<string, { attempt: number; replay: Replay }> = only.length ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const queue = jobs.filter((j) => !only.length || only.includes(j.id.split('/')[0]!));
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 1)) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const r = await run(job.room, job.attempt);
      const secs = r.replay ? r.replay.reduce((n, [, t]) => n + t, 0) / 60 : 0;
      console.log(job.id.padEnd(17), r.replay ? `solved in ${secs.toFixed(1)} s` : `NO SOLUTION (exhausted: ${r.exhausted}, reached guide step ${r.best})`, `(${r.seen} states)`);
      if (r.replay) out[job.id] = { attempt: job.attempt, replay: r.replay }; else { delete out[job.id]; process.exitCode = 1; }
    }
  }));
  const sorted = Object.fromEntries(jobs.filter((j) => out[j.id]).map((j) => [j.id, out[j.id]]));
  writeFileSync(file, JSON.stringify(sorted) + '\n');
}
