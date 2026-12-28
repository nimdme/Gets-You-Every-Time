import { expect, it } from 'vitest';
import { stopsOf, wayOf } from '../../src/content/flight.ts';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { KEEP } from '../../src/content/story.ts';
import { parseRoom, TILE } from '../../src/core/room.ts';

// "Lost" waits for somebody to find him, and nobody can skip the last step
const flown = ROOMS.filter((r) => !r.endless && r.id !== 'last-step').map((r) => [r.id, r] as const);
const start = (r: (typeof ROOMS)[number]) => { const { start: p } = parseRoom(r); return { x: p.x * TILE + 9, y: (p.y + 1) * TILE }; };

it.each(flown)('a flight through %s tells its story', (id, room) => {
  const stops = stopsOf(room, start(room), new Set()), lines = stops.map((s) => s.line);
  // the silence there is the story
  if (id === 'nobody') { expect(lines).toEqual([]); return; }
  expect(lines.length).toBeGreaterThan(0);
  const said = [...Object.values(room.opening ?? {}), ...room.traps.flatMap((t) => t.actions).flatMap((a) => (a.do === 'say' || a.do === 'focus' ? [a.line] : []))];
  for (const line of said) if (KEEP.has(line)) expect(lines).toContain(line);
  // nothing about dodging things that cannot reach him
  for (const line of lines) expect(line).not.toMatch(/^meet/);
  expect(new Set(lines).size).toBe(lines.length);
});
it.each(flown)('the way through %s goes from him to the balloon and stays in the room', (_, room) => {
  const { cols, rows, balloon } = parseRoom(room), from = start(room), way = wayOf(room, stopsOf(room, from, new Set()), from);
  expect(way[0]).toEqual(from);
  expect(Math.abs(way.at(-1)!.x - balloon.x * TILE)).toBeLessThan(TILE);
  for (const p of way) expect(p.x >= 0 && p.x <= cols * TILE && p.y > 0 && p.y <= rows * TILE, JSON.stringify(p)).toBe(true);
});
it('does not say again what he has heard, except what he is passing for the first time', () => {
  const room = ROOMS.find((r) => r.id === 'shy-gap')!;
  expect(stopsOf(room, start(room), new Set(['gap.start', 'gap.back'])).map((s) => s.line)).toEqual(['draw.build']);
});
it('never lets anybody miss the first joke', () => {
  const room = ROOMS.find((r) => r.id === 'first-step')!;
  expect(stopsOf(room, start(room), new Set()).find((s) => s.line === 'step.fall')?.drops).toContain('a');
});
