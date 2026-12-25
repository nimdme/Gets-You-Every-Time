// Finds a winning input sequence for every room and saves it for the tests.
// Run with `pnpm solve` after changing a room or the movement rules.
// Each room is solved in its own worker, a few at a time.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { ROOMS } from '../src/content/rooms/index.ts';
import { solve, type Replay } from '../tests/solver.ts';

type Result = ReturnType<typeof solve>;
if (!isMainThread) {
  parentPort!.postMessage(solve(ROOMS[workerData.room]!, workerData.attempt));
} else {
  const run = (room: number, attempt: number) => new Promise<Result>((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { room, attempt } });
    w.once('message', ok);
    w.once('error', bad);
  });
  // The first attempt of the first room is a scripted fall, so solve its second attempt.
  const jobs = ROOMS.map((r, i) => ({ id: r.id, room: i, attempt: r.id === 'first-step' ? 1 : 0 }));
  const out: Record<string, { attempt: number; replay: Replay }> = {};
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism() - 1)) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const r = await run(job.room, job.attempt);
      const secs = r.replay ? r.replay.reduce((n, [, t]) => n + t, 0) / 60 : 0;
      console.log(job.id.padEnd(14), r.replay ? `solved in ${secs.toFixed(1)} s` : `NO SOLUTION (exhausted: ${r.exhausted}, reached guide step ${r.best})`, `(${r.seen} states)`);
      if (r.replay) out[job.id] = { attempt: job.attempt, replay: r.replay }; else process.exitCode = 1;
    }
  }));
  const sorted = Object.fromEntries(jobs.filter((j) => out[j.id]).map((j) => [j.id, out[j.id]]));
  writeFileSync(new URL('../tests/replays.json', import.meta.url), JSON.stringify(sorted) + '\n');
}
