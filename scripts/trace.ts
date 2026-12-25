// Prints where the saved solution goes: node scripts/trace.ts <room-id>
import { readFileSync } from 'node:fs';
import { ROOMS } from '../src/content/rooms/index.ts';
import { Sim } from '../src/core/sim.ts';
import { expand } from '../tests/solver.ts';

const id = process.argv[2]!;
const saved = JSON.parse(readFileSync(new URL('../tests/replays.json', import.meta.url), 'utf8'))[id];
const sim = new Sim(ROOMS.find((r) => r.id === id)!, saved.attempt);
for (const input of expand(saved.replay)) {
  sim.step(input);
  const { player: p, balloon: b, tick } = sim.state;
  const ev = sim.events.map((e) => e.type).join(' ');
  if (tick % 20 === 0 || ev) console.log(`${(tick / 60).toFixed(2)}s tile ${(p.x / 30).toFixed(1)},${(p.y / 30).toFixed(1)} balloon ${(b.x / 30).toFixed(1)},${(b.y / 30).toFixed(1)} ${ev}`);
}
