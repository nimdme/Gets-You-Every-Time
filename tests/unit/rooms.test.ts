import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { readFileSync } from 'node:fs';
import { FALL_LINES, IDLE_LINES, LINES, TUMBLE_LINES } from '../../src/content/story.ts';
import { parseRoom } from '../../src/core/room.ts';
import type { RoomDef } from '../../src/core/types.ts';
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

  it('sets off every hazard that waits, and no other', () => {
    for (const h of room.hazards ?? []) expect(room.traps.some((t) => t.actions.some((a) => a.do === 'strike' && a.hazard === h.id)), h.id).toBe(!!h.waits);
  });

  it('can be finished without precise timing', () => {
    const { attempt, replay } = replays[id]!;
    const sim = new Sim(room, attempt);
    for (const input of expand(replay)) sim.step(input);
    expect(sim.state.status).toBe('done');
  });

  it.runIf(room.traps.some((t) => t.attempts?.of))('has a way through on the next try too, when the tricks have moved', () => {
    const { attempt, replay } = replays[`${id}/1`]!;
    expect(attempt).toBe(1);
    const sim = new Sim(room, attempt);
    for (const input of expand(replay)) sim.step(input);
    expect(sim.state.status).toBe('done');
  });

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
  expect(expand(replays.nobody!.replay).length / 60).toBeGreaterThan(55);
});

it('never strands a player who misses a launch', () => {
  for (const room of ROOMS) for (const trap of room.traps) {
    if (trap.actions.some((a) => a.do === 'spring' || a.do === 'shove')) expect(trap.repeat, room.id).toBeGreaterThan(0);
  }
});

it('turns the drums over only where nobody sees it, and the skins agree', () => {
  const kinds = (drums: { skin: string; throws: boolean }[]) => [...new Set(drums.map((d) => `${d.skin} ${d.throws ? 'throws' : 'holds'}`))].sort();
  for (const r of ROOMS) if (r.drums && r.chapter < 3 && r.id !== 'wrong-drums') expect(kinds(r.drums), r.id).toEqual(kinds(r.drums).filter((k) => (r.id === 'wrong-balloons' ? ['stars throws'] : ['stars holds', 'stripes throws']).includes(k)));
  const def = ROOMS.find((r) => r.id === 'wrong-drums')!, { attempt, replay } = replays['wrong-drums']!, sim = new Sim(def, attempt);
  for (const input of expand(replay)) sim.step(input);
  expect(kinds(sim.state.drums)).toEqual(['stars throws', 'stripes holds']);
  for (const t of def.traps) for (const a of t.actions) if (a.do === 'turn') {
    const b = sim.state.blocks.find((q) => q.id === a.block)!;
    expect((t.when as { enter: { x: number } }).enter.x - (b.x + b.w) / 30, a.block).toBeGreaterThan(20);
  }
  // from a bench in the second half they have turned over already
  const late = new Sim(def, 1, { bench: 1 }); late.step({ left: false, right: false, jump: false });
  expect(kinds(late.state.drums)).toEqual(['stars throws', 'stripes holds']);
});
it('cannot be crossed without knowing which drum is which', () => {
  const def = ROOMS.find((r) => r.id === 'by-heart')!, run = (bench: number, throws: boolean) => solve({ ...def, drums: def.drums!.map((d) => ({ ...d, throws })) }, 0, { bench, limit: 60_000 }).replay;
  // the first gap has a board over it, the second a wall behind it
  expect(run(0, false)).toBeNull();
  expect(run(-1, true)).toBeNull();
});
it('cannot be crossed with old habits', () => {
  const room = (id: string) => ROOMS.find((r) => r.id === id)!, stuck = (def: RoomDef) => { const r = solve(def, 0); expect(r.replay, def.id).toBeNull(); expect(r.exhausted).toBe(true); };
  // nobody lets go of the coat
  stuck({ ...room('inside-out'), noGlide: true });
  // nobody trusts a drum to throw, or to hold
  for (const id of ['drums', 'wrong-drums']) {
    // without the trick floors, or they would be what stops them
    const def = { ...room(id), traps: room(id).traps.filter((t) => !t.trick) };
    stuck({ ...def, drums: def.drums!.map((d) => ({ ...d, throws: false })) });
    stuck({ ...def, unreal: def.drums!.filter((d) => !d.throws).map((d) => d.block) });
  }
}, 60_000);

it('uses every line somewhere, and never writes the same one twice', () => {
  // the ending repeats the first joke on purpose
  const lines = Object.entries(LINES).filter(([id]) => !id.startsWith('end.'));
  expect(new Set(lines.map(([, l]) => l.text)).size).toBe(lines.length);
  const code = ['Intro', 'Interlude', 'Ending', 'Credits', 'Reflection', 'RoomScene'].map((f) => readFileSync(`src/scenes/${f}.ts`, 'utf8')).join() + JSON.stringify(ROOMS) + [...FALL_LINES, ...IDLE_LINES, ...TUMBLE_LINES].map((l) => `'${l}'`);
  for (const id of Object.keys(LINES)) expect(code.includes(`'${id}'`) || code.includes(`"${id}"`), id).toBe(true);
});

it('has both readings for every line', () => {
  for (const [id, line] of Object.entries(LINES)) {
    if (id.startsWith('end.')) continue;
    expect(line.text && line.first && line.second).toBeTruthy();
    // "Grandpa ... he" gives away who is talking
    expect(line.text, id).not.toMatch(/\b(he|him|his|himself)\b/i);
    expect(line.text).not.toMatch(/wren|tomas|grand(child|son|daughter|kid)|(you're|you are|your|i'm|i am) (my )?grandpa|,\s*grandpa[.?!]|\bfell \d|\d/i);
  }
});

const swings = ROOMS.flatMap((r) => (r.hazards ?? []).flatMap((h, i) => (h.look === 'mallet' ? [[r.id, r, i] as const] : [])));
it.each(swings)('the mallet in %s lets you past if you stop', (_, room, i) => {
  const h = room.hazards![i]!, trap = room.traps.find((t) => t.actions.some((a) => a.do === 'strike' && a.hazard === h.id))!;
  const { solid } = new Sim(room, 1).room, floor = Math.round(h.y + h.r! + 1);
  let edge = Math.floor(h.x);
  while (solid[floor]![edge - 1]) edge--;
  // they run in at full speed. react: how long after it sets off they stop, or null if they never do
  const run = (react: number | null) => {
    const sim = new Sim(room, 1), s = sim.state, late = (edge + 0.3 - (trap.when as { enter: { x: number } }).enter.x) / 6.83;
    Object.assign(s.player, { x: (edge + 0.3) * 30, y: floor * 30 - 28, vx: 205, vy: 0, grounded: true });
    if (late > 0) { s.tick = 100; s.going[i] = 100 - Math.round(late * 60); s.fired[room.traps.indexOf(trap)] = true; }
    for (let t = 0; t < 900 && s.status === 'playing' && s.player.x < (h.x + 3) * 30; t++) {
      const age = s.going[i]! < 0 ? -1 : (s.tick - s.going[i]!) / 60, wait = react !== null && age > react && age < h.secs;
      sim.step({ left: wait && s.player.x > Math.max(h.x - 4.1, edge + 0.3) * 30, right: !wait, jump: false });
      if (sim.events.some((e) => e.type === 'struck')) return 'hit';
    }
    return 'past';
  };
  for (const react of [0.2, 0.3, 0.4, 0.5]) expect(run(react), `${react} s`).toBe('past');
});
it('has every nail in the floor, not in the air', () => {
  for (const r of ROOMS) for (const h of r.hazards ?? []) if (h.look === 'nails' && !h.down) {
    const { solid } = new Sim(r, 1).room, trick = new Sim(r, 1).state.blocks;
    for (let x = h.x; x < h.x + h.w!; x++) expect((solid[h.y]?.[x] || trick.some((b) => b.y === h.y * 30 && b.x <= x * 30 && b.x + b.w > x * 30)) && !solid[h.y - 1]?.[x], `${r.id} ${h.id} at ${x}`).toBe(true);
  }
});
it.each(ROOMS.filter((r) => !r.climb).map((r) => [r.id, r] as const))('%s can be done while the story keeps the tricks away', (id, room) => {
  const { attempt, replay } = replays[id]!, heard = new Set<string>(), sim = new Sim(room, attempt, { heard });
  for (const input of expand(replay)) { if (sim.state.status !== 'playing') break; sim.step(input); for (const e of sim.events) if (e.type === 'say') heard.add(e.line); }
  // without the tricks some floors stay, and the keys come out of step. Then find another way
  if (sim.state.status === 'fallen') expect(solve({ ...room, traps: room.traps.filter((t) => !t.trick) }, attempt).replay).not.toBeNull();
});

// from the ledge before a pair to the one after it
it.each([['by-heart', 'j', 'i', [88, 5], [106, 7]], ['wrong-drums', 'f', 'g', [67, 12], [86, 6]], ['wrong-drums', 'h', 'j', [88, 6], [118, 6]]] as const)('in %s only drum %s gets you across, not %s', (id, right, wrong, [x, y], [gx, gy]) => {
  const d = ROOMS.find((r) => r.id === id)!, map = d.map.map((l) => l.replace('B', '.'));
  map[gy] = `${map[gy]!.slice(0, gx)}B${map[gy]!.slice(gx + 1)}`;
  const without = (drum: string) => solve({ ...d, map, unreal: [drum], benches: [{ x, y }], hazards: d.hazards!.filter((h) => h.look === 'nails'), traps: d.traps.filter((t) => 'landOn' in t.when && !t.trick) }, 1, { bench: 0, limit: 40_000 }).replay;
  expect(without(wrong)).not.toBeNull();
  expect(without(right)).toBeNull();
}, 30_000);

it.each(ROOMS.filter((r) => r.hazards?.length).map((r) => [r.id, r] as const))('%s never hits somebody who is standing still', (_, room) => {
  for (let bench = -1; bench < (room.benches?.length ?? 0); bench++) {
    const sim = new Sim(room, 1, { bench });
    for (let i = 0; i < 900; i++) { sim.step({ left: false, right: false, jump: false }); expect(sim.state.status, `from bench ${bench}`).toBe('playing'); }
  }
  const sim = new Sim(room, 1), { solid } = sim.room;
  room.hazards!.forEach((h, i) => {
    if (!h.every || h.look === 'pendulum') return;
    if (h.dx) expect(Math.abs(h.dx) / h.secs, h.id).toBeLessThan(7.6);
    for (let t = 0; t < h.every * 60; t++) {
      const a = sim.spot(i, t);
      if (a?.hurts) solid.forEach((row, y) => row.forEach((on, x) => { if (on && y && !solid[y - 1]![x] && a.x < x + 0.8 && a.x + a.w > x + 0.2) expect(a.y < y && a.y + a.h > y - 0.83, `${h.id} at ${x}`).toBe(false); }));
    }
  });
});
it('does not go dark on somebody who has only just come back to a bench', () => {
  for (const room of ROOMS) (room.benches ?? []).forEach((_, bench) => {
    const sim = new Sim(room, 1, { bench });
    for (let i = 0; i < 90; i++) {
      sim.step({ left: false, right: false, jump: false });
      expect(sim.events.some((e) => e.type === 'strike' && e.look === 'dark'), `${room.id}, bench ${bench}`).toBe(false);
    }
  });
});
// from the edge of one ledge to the next, in tiles
it.each([
  ['inside-out', 23, 14, 27], ['inside-out', 30, 14, 34], ['cold-wind', 32, 14, 36], ['cold-wind', 39, 14, 42], ['cold-wind', 45, 13, 48], ['cold-wind', 51, 14, 54],
  ['nobody', 346, 20, 349], ['nobody', 352, 19, 356], ['nobody', 359, 18, 364], ['nobody', 367, 19, 371], ['nobody', 374, 17, 379], ['nobody', 382, 19, 386],
])('%s: whoever sets off from %i in the calm gets across, with no lantern', (id, edge, y, next) => {
  const def = { ...ROOMS.find((r) => r.id === id)!, traps: [], hazards: [] }, { on, off } = def.gust!;
  let calm = 0;
  for (let wait = 0; wait < (on + off) * 60; wait += 3) {
    let set = false;
    const across = [12, 30, 90].some((hold) => {
      const sim = new Sim(def, 1), p = sim.state.player;
      Object.assign(p, { x: (edge - 2.6) * 30, y: y * 30 - 32 });
      for (let i = 0; i < 60 + wait; i++) sim.step({ left: false, right: false, jump: false });
      for (let i = 0, from = -1; i < 240 && p.y < (y + 4) * 30; i++) {
        if (from < 0 && p.x + 22 > edge * 30 - 4) { from = i; set = !sim.gustAt().on; }
        sim.step({ left: false, right: true, jump: from >= 0 && i - from < hold });
        if (from >= 0 && p.grounded && p.x > (next - 0.9) * 30) return true;
      }
      return false;
    });
    if (set) { calm++; expect(across, `after ${wait} ticks`).toBe(true); }
  }
  expect(calm).toBeGreaterThan(10);
});
it('lets him drop from the ledge onto the first of the good words, and still catches him if he misses', () => {
  const room = ROOMS.find((r) => r.id === 'good-words')!;
  const go = (hold: number, stop = Infinity) => {
    const sim = new Sim(room, 0), p = sim.state.player, seen: string[] = [];
    Object.assign(p, { x: 23 * 30, y: 8 * 30 - 32 });
    for (let i = 0; i < 20; i++) sim.step({ left: false, right: false, jump: false });
    for (let i = 0, off = -1; i < 500; i++) {
      if (off < 0 && p.x + 22 > 26 * 30 - 4) off = i;
      sim.step({ left: false, right: p.x < stop, jump: off >= 0 && i - off < hold });
      seen.push(...sim.events.map((e) => e.type));
      if (p.on === 'a') return 'landed';
      if (seen.includes('caught')) return 'caught';
    }
    return 'neither';
  };
  // just walking off, a small jump, a big one, and with the coat open
  for (const hold of [0, 8, 24]) expect(go(hold), `jump held for ${hold}`).toBe('landed');
  // straight down beside it
  expect(go(0, 26 * 30 + 2)).toBe('caught');
});
