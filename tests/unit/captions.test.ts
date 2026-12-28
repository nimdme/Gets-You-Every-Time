import { expect, it } from 'vitest';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { KEEP, type LineId } from '../../src/content/story.ts';
import { Sim } from '../../src/core/sim.ts';
import { Captions, readTime } from '../../src/ui/captions.ts';
import saved from '../replays.json';
import { expand, type Replay } from '../solver.ts';

const replays = saved as unknown as Record<string, { attempt: number; replay: Replay }>;
const make = () => {
  const el = { textContent: '', classList: { add() {}, remove() {} } };
  const c = new Captions(el as unknown as HTMLElement);
  return { c, id: () => (c as unknown as { now: LineId | null }).now };
};

it('lets tips give way, but never a line the story needs', () => {
  const { c, id } = make();
  c.offer('gap.start');
  expect(c.offer('gap.kind')).toBe(false);
  c.offer('gap.back');
  expect(id()).toBe('gap.back');
  expect(c.offer('gap.kind')).toBe(false);
  c.offer('draw.build', true);
  c.tick(readTime('gap.back') + 0.01);
  expect(id()).toBe('draw.build');
});

it.each(ROOMS.map((r) => [r.id, r] as const))('%s says everything that matters, to the end', (name, room) => {
  const { attempt, replay } = replays[name]!, sim = new Sim(room, attempt), { c, id } = make();
  const told = new Set<string>(), up = new Map<string, number>();
  const tell = (line: LineId, wait = false) => { if (!told.has(line) && c.offer(line, wait)) told.add(line); };
  const watch = (secs: number) => { const now = id(); if (now) up.set(now, (up.get(now) ?? 0) + secs); c.tick(secs); };
  const wanted = new Set<string>();
  const opening = room.opening?.[attempt] as LineId | undefined;
  if (opening) { if (KEEP.has(opening)) wanted.add(opening); tell(opening); }
  for (let i = 0; i < 90; i++) watch(1 / 60);
  for (const input of expand(replay)) {
    if (sim.state.status !== 'playing') break;
    sim.step(input);
    for (const e of sim.events) if (e.type === 'say') { if (KEEP.has(e.line)) wanted.add(e.line); tell(e.line as LineId, e.wait); }
    watch(1 / 60);
  }
  c.settle();
  let waited = 0;
  for (; c.keeping; waited += 1 / 60) watch(1 / 60);
  expect(waited).toBeLessThan(14);
  for (const line of wanted) expect(up.get(line) ?? 0, line).toBeGreaterThan(readTime(line as LineId) - 0.05);
  if (waited > 5) console.log(`${name}: a perfect run waits ${waited.toFixed(1)} s`);
});
it('asks whether they are remembered, and answers it straight away', async () => {
  const { readFileSync } = await import('node:fs');
  expect(readFileSync('src/scenes/Interlude.ts', 'utf8')).toContain("4: { hill: ['hill.who', 'hill.plenty']");
});
