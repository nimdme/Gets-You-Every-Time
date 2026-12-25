import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { readFileSync } from 'node:fs';
import { FALL_LINES, IDLE_LINES, LINES, TUMBLE_LINES } from '../../src/content/story.ts';
import { parseRoom } from '../../src/core/room.ts';
import { Sim } from '../../src/core/sim.ts';
import saved from '../replays.json';
import { expand, solve, type Replay } from '../solver.ts';

const replays = saved as unknown as Record<string, { attempt: number; replay: Replay }>;

describe.each(ROOMS.map((r) => [r.id, r] as const))('%s', (id, room) => {
  it('is well formed and only uses written lines', () => {
    expect(() => parseRoom(room)).not.toThrow();
    const used = [
      ...Object.values(room.opening ?? {}),
      ...room.traps.flatMap((t) => t.actions).flatMap((a) => (a.do === 'say' ? [a.line] : [])),
    ];
    for (const line of used) expect(LINES).toHaveProperty([line]);
  });

  it('can be finished without precise timing', () => {
    const { attempt, replay } = replays[id]!;
    const sim = new Sim(room, attempt);
    for (const input of expand(replay)) sim.step(input);
    expect(sim.state.status).toBe('done');
  });

  // The very last step is meant to be taken by anyone.
  it.skipIf(id === 'last-step')('cannot be finished by only holding right', () => {
    const sim = new Sim(room, 0);
    for (let i = 0; i < 1200 && sim.state.status === 'playing'; i++) sim.step({ left: false, right: true, jump: false });
    expect(sim.state.status).not.toBe('done');
  });
});

it('always catches a new player on the first step', () => {
  const r = solve(ROOMS[0]!, 0);
  expect(r.replay).toBeNull();
  expect(r.exhausted).toBe(true);
});

it('never lets the easy way be finished without a light from an earlier fall', () => {
  // Without the hard-way platforms, only the low road is left.
  const room = ROOMS.find((r) => r.id === 'easy-way')!;
  const lowOnly = { ...room, looks: {}, loops: [], map: room.map.map((l, i) => (i < 3 ? l.replace(/[^PB]/g, '.') : l)), traps: room.traps.filter((t) => !('landOn' in t.when)) };
  const r = solve(lowOnly, 0);
  expect(r.replay).toBeNull();
  expect(r.exhausted).toBe(true);
});

it('leaves the player alone for long enough to miss the voice', () => {
  const room = ROOMS.find((r) => r.id === 'nobody')!;
  expect(room.opening).toBeUndefined();
  expect(room.traps.flatMap((t) => t.actions).filter((a) => a.do === 'say' || a.do === 'hint')).toEqual([]);
  // Even somebody who never stops, looks or falls is alone for about a minute. Most will take twice as long.
  expect(expand(replays.nobody!.replay).length / 60).toBeGreaterThan(55);
});

it('never strands a player who misses a launch', () => {
  for (const room of ROOMS) for (const trap of room.traps) {
    if (trap.actions.some((a) => a.do === 'spring' || a.do === 'shove')) expect(trap.repeat, room.id).toBeGreaterThan(0);
  }
});

it('uses every line somewhere, and never writes the same one twice', () => {
  // The ending repeats the first joke on purpose.
  const lines = Object.entries(LINES).filter(([id]) => !id.startsWith('end.'));
  expect(new Set(lines.map(([, l]) => l.text)).size).toBe(lines.length);
  const code = ['Intro', 'Interlude', 'Ending', 'Credits', 'Reflection', 'RoomScene'].map((f) => readFileSync(`src/scenes/${f}.ts`, 'utf8')).join() + JSON.stringify(ROOMS) + [...FALL_LINES, ...IDLE_LINES, ...TUMBLE_LINES].map((l) => `'${l}'`);
  for (const id of Object.keys(LINES)) expect(code.includes(`'${id}'`) || code.includes(`"${id}"`), id).toBe(true);
});

it('has both readings for every line', () => {
  for (const [id, line] of Object.entries(LINES)) {
    if (id.startsWith('end.')) continue; // By then the truth is out.
    expect(line.text && line.first && line.second).toBeTruthy();
    // "Grandpa ... he" can only be said by somebody else, so it would give away who is talking.
    expect(line.text, id).not.toMatch(/\b(he|him|his|himself)\b/i);
    // Grandpa may be spoken of, but no line may say who the player is or count their falls.
    expect(line.text).not.toMatch(/wren|tomas|grand(child|son|daughter|kid)|(you're|you are|your|i'm|i am) (my )?grandpa|,\s*grandpa[.?!]|\bfell \d|\d/i);
  }
});
