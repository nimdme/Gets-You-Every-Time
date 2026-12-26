import { spotOf } from '../../src/core/hazard.ts';
import { describe, expect, it } from 'vitest';
import { parseRoom, screens } from '../../src/core/room.ts';
import { freshSave, loadSave, writeSave } from '../../src/core/save.ts';
import { PLAYER, Sim } from '../../src/core/sim.ts';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { TILE } from '../../src/core/room.ts';
import type { Input, RoomDef } from '../../src/core/types.ts';

const none: Input = { left: false, right: false, jump: false };
const right: Input = { ...none, right: true };
const floor = '#'.repeat(32);
const room = (map: string[], extra: Partial<RoomDef> = {}): RoomDef => ({ id: 't', chapter: 1, map, traps: [], ...extra });
const run = (sim: Sim, input: Input, n: number) => { for (let i = 0; i < n; i++) sim.step(input); };

describe('movement', () => {
  const apex = (hold: number) => {
    const sim = new Sim(room(['..P..........................B..', floor]));
    const y0 = sim.state.player.y;
    let top = y0;
    for (let i = 0; i < 60; i++) { sim.step({ ...none, jump: i < hold }); top = Math.min(top, sim.state.player.y); }
    return (y0 - top) / 30;
  };
  it('jumps higher when jump is held', () => {
    expect(apex(40)).toBeGreaterThan(2.7);
    expect(apex(40)).toBeLessThan(3);
    expect(apex(4)).toBeLessThan(apex(40) - 1);
  });
  const cliff = () => {
    const sim = new Sim(room(['..P..........................B..', '#####...........................']));
    while (sim.state.player.grounded) sim.step(right);
    return sim;
  };
  it('still allows a jump just after leaving a ledge, but not later', () => {
    const soon = cliff();
    run(soon, right, 3);
    soon.step({ ...right, jump: true });
    expect(soon.state.player.vy).toBeLessThan(0);
    const late = cliff();
    run(late, right, 12);
    late.step({ ...right, jump: true });
    expect(late.state.player.vy).toBeGreaterThan(0);
  });
  it('remembers a jump pressed just before landing', () => {
    const sim = new Sim(room(['..P..........................B..', floor]));
    run(sim, { ...none, jump: true }, 2);
    while (sim.state.player.vy < 0 || (sim.room.rows - 1) * 30 - PLAYER.h - sim.state.player.y > 20) sim.step(none);
    let jumped = false;
    for (let i = 0; i < 8; i++) { sim.step({ ...none, jump: true }); jumped ||= sim.events.some((e) => e.type === 'jump'); }
    expect(jumped).toBe(true);
  });
});

describe('traps', () => {
  it('limits traps to the right attempts', () => {
    const def = room(['..P..........................B..', 'aaaaa' + '#'.repeat(27)], {
      traps: [{ when: { landOn: 'a' }, attempts: { min: 1 }, actions: [{ do: 'drop', block: 'a' }] }],
    });
    const first = new Sim(def, 0), second = new Sim(def, 1);
    run(first, none, 90);
    run(second, none, 90);
    expect(first.state.status).toBe('playing');
    expect(second.state.status).toBe('fallen');
  });
  it('carries a player standing on a moving block', () => {
    const sim = new Sim(room(['..P..........................B..', 'aaaaa...........................'], {
      traps: [{ when: { after: 0.1 }, actions: [{ do: 'move', block: 'a', dx: 5, dy: 0, secs: 1 }] }],
    }));
    const x = sim.state.player.x;
    run(sim, none, 90);
    expect(sim.state.player.x - x).toBeCloseTo(150, 0);
    expect(sim.state.player.grounded).toBe(true);
  });
  it('lifts a squeezed player out instead of trapping them', () => {
    const sim = new Sim(room(['aa.#.........................B..', 'aaP#............................', floor], {
      traps: [{ when: { after: 0.1 }, actions: [{ do: 'move', block: 'a', dx: 1, dy: 0, secs: 0.4 }] }],
    }));
    run(sim, none, 60);
    expect(sim.state.player.y + PLAYER.h).toBeLessThanOrEqual(16 * 30);
    expect(sim.state.player.grounded).toBe(true);
  });
  it('does not let a fleeing balloon be caught in flight', () => {
    const sim = new Sim(room(['..P....B........................', floor], {
      traps: [{ when: { after: 0 }, actions: [{ do: 'balloon', x: 0, y: 16, secs: 0.5 }] }],
    }));
    run(sim, right, 28);
    expect(sim.state.status).toBe('playing');
  });
});

describe('traps that repeat', () => {
  it('launches again each time the player lands on the spring', () => {
    const sim = new Sim(room(['..P..........................B..', 'aaaa' + '#'.repeat(28)], {
      traps: [{ when: { landOn: 'a' }, repeat: 0.3, actions: [{ do: 'spring', block: 'a', vy: -600, delay: 0.1 }] }],
    }));
    let launches = 0;
    for (let i = 0; i < 300; i++) { sim.step(none); launches += Number(sim.events.some((e) => e.type === 'spring')); }
    expect(launches).toBeGreaterThanOrEqual(4);
  });
  it('brings a missed ferry back to a waiting player', () => {
    const def = room(['..P..........................B..', '#####.aaa.......................'], {
      traps: [
        { when: { after: 0 }, actions: [{ do: 'send', block: 'a', dx: 10, dy: 0, secs: 0.3 }] },
        { when: { enter: { x: 0, y: 0, w: 5, h: 18 } }, away: 'a', repeat: 1, actions: [{ do: 'send', block: 'a', dx: 0, dy: 0, secs: 0.3, delay: 0.5 }] },
      ],
    });
    const sim = new Sim(def), at = () => sim.state.blocks[0]!.x / 30;
    run(sim, none, 25);
    expect(at()).toBeCloseTo(16, 1);
    run(sim, none, 60);
    expect(at()).toBeCloseTo(6, 1);
  });
});

describe('coat, lanterns and benches', () => {
  const ledge = (extra: Partial<RoomDef> = {}) => room(['..P..........................B..', '######..........................', ...Array(10).fill('')], extra);
  const drift = (sim: Sim, input: Input) => { let n = 0; while (sim.state.status === 'playing' && n++ < 600) sim.step(input); return n; };
  it('floats while jump is held, and not where the coat is off', () => {
    const jump = { ...right, jump: true };
    const float = drift(new Sim(ledge()), jump);
    expect(float).toBeGreaterThan(drift(new Sim(ledge()), right) + 60);
    expect(float).toBeGreaterThan(drift(new Sim(ledge({ noGlide: true })), jump) + 60);
  });
  it('lets steam lift an open coat only', () => {
    const def = room(['..P..........................B..', floor], { winds: [{ x: 0, y: 4, w: 8, h: 14 }] });
    const open = new Sim(def), shut = new Sim(def);
    run(open, { ...none, jump: true }, 120);
    run(shut, none, 120);
    expect(open.state.player.y).toBeLessThan(200);
    expect(shut.state.player.grounded).toBe(true);
  });
  it('turns a fall into a light that lifts once', () => {
    const first = new Sim(ledge());
    drift(first, right);
    const light = first.lanternFromFall();
    const next = new Sim(ledge(), 1, { lanterns: [light] });
    let lifts = 0;
    for (let i = 0; i < 300; i++) { next.step({ ...right, jump: i > 32 && i < 72 }); lifts += next.events.filter((e) => e.type === 'lantern').length; }
    expect(lifts).toBe(1);
  });
  it('returns to the last bench passed', () => {
    const def = room(['..P..........................B..', floor], { benches: [{ x: 8, y: 16 }] });
    const sim = new Sim(def);
    run(sim, right, 90);
    expect(sim.state.bench).toBe(0);
    expect(new Sim(def, 1, { bench: 0 }).state.player.x).toBeGreaterThan(8 * 30);
  });
});

describe('chapter 2 rules', () => {
  const still = (sim: Sim, n: number) => run(sim, none, n);
  it('carries a rider along a belt, and drops them where it starts again', () => {
    const sim = new Sim(room(['..P..........................B..', '..aa............................'], { belts: [{ blocks: ['a'], from: 2, to: 10, speed: 3 }] }));
    const x = sim.state.player.x;
    still(sim, 60);
    expect(sim.state.player.x - x).toBeCloseTo(90, -1);
    still(sim, 240);
    expect(sim.state.status).toBe('fallen');
  });
  it('blinks a block out, but not near a lantern', () => {
    const def = room(['..P..........................B..', 'aaaa............................'], { blinks: [{ block: 'a', on: 0.5, off: 1 }] });
    const dark = new Sim(def), lit = new Sim(def, 1, { lanterns: [{ x: 90, y: 440 }] });
    still(dark, 120);
    still(lit, 120);
    expect(dark.state.status).toBe('fallen');
    expect(lit.state.player.grounded).toBe(true);
  });
  it('lets the player fall through what is not real', () => {
    const sim = new Sim(room(['..P..........................B..', 'aaaa............................'], { unreal: ['a'] }));
    still(sim, 90);
    expect(sim.state.status).toBe('fallen');
  });
  it('pops a wrong balloon, throws the player up, and brings it back', () => {
    const sim = new Sim(room(['..P..........................B..', floor], { decoys: [{ x: 3, y: 16 }] }));
    run(sim, right, 12);
    expect(sim.state.popped[0]).toBeGreaterThan(sim.state.tick);
    expect(sim.state.player.vy).toBeLessThan(-200);
    expect(sim.state.status).toBe('playing');
    run(sim, right, 160);
    expect(sim.state.popped[0]).toBeLessThanOrEqual(sim.state.tick);
  });
});

it('rejects broken room maps', () => {
  expect(() => parseRoom(room(['..P.....', floor]))).toThrow(/one B/);
  expect(() => parseRoom(room(['..P..B..aa', '........a.', floor]))).toThrow(/rectangle/);
  expect(() => screens([floor + '#'])).toThrow(/wide/);
  expect(() => parseRoom(room(['..P..B..', floor], { benches: [{ x: 3, y: 12 }] }))).toThrow(/bench/);
});

describe('save', () => {
  const store = (value: string | null = null) => ({ value, getItem() { return this.value; }, setItem(_: string, v: string) { this.value = v; } });
  it('round-trips', () => {
    const s = store();
    writeSave(s, { ...freshSave(), room: 2, falls: 14 });
    expect(loadSave(s, 5)).toMatchObject({ room: 2, falls: 14 });
  });
  it('moves a save from before the drums to the same room', () => {
    const before = ['first-step', 'shy-gap', 'runaway', 'easy-way', 'every-trick', 'again', 'ducks', 'lake', 'old-bulbs', 'wrong-balloons', 'cold-wind', 'the-watch', 'words', 'big-wheel', 'nobody', 'whats-left', 'ana', 'under-snow', 'empty-wheel', 'lost', 'got-you', 'good-words', 'who-is-that', 'one-more-ride', 'last-step'];
    before.forEach((id, i) => {
      const s = loadSave(store(JSON.stringify({ version: 1, room: i, attempt: 2, bench: 1, falls: 9, heard: [['promise', i]] })), ROOMS.length);
      expect(ROOMS[s.room]!.id).toBe(id);
      expect(ROOMS[s.heard[0]![1]]!.id).toBe(id);
      expect(s).toMatchObject({ version: 3, attempt: 2, bench: 1, falls: 9 });
      const again = store(); writeSave(again, s);
      expect(loadSave(again, ROOMS.length).room).toBe(s.room);
    });
  });
  it('moves a save from before "By heart" to the same room', () => {
    const before = ROOMS.map((r) => r.id).filter((id) => id !== 'by-heart');
    before.forEach((id, i) => expect(ROOMS[loadSave(store(JSON.stringify({ version: 2, room: i })), ROOMS.length).room]!.id).toBe(id));
  });
  it('survives damaged or out-of-range data', () => {
    expect(loadSave(store('{oops'), 5)).toEqual(freshSave());
    expect(loadSave(store('{"version":2,"room":99,"falls":-3,"settings":{"music":"loud"}}'), 5)).toMatchObject({ room: 4, falls: 0, settings: { music: 0.6 } });
  });
});

describe('drums and the coat', () => {
  const floor3 = ['..P....................B.......', '.....aaa.......................', '#'.repeat(32)];
  const on = (skin: 'stripes' | 'stars' | 'blank', throws: boolean, more = {}) => new Sim(room(floor3, { drums: [{ block: 'a', skin, throws, ...more }] }));
  const drop = (sim: Sim) => { Object.assign(sim.state.player, { x: 6 * TILE, y: sim.state.blocks[0]!.y - 90, vy: 0, grounded: false }); };
  const thrown = (sim: Sim, ticks: number) => { let n = 0; for (let i = 0; i < ticks; i++) { sim.step(none); n += sim.events.filter((e) => e.type === 'spring').length; } return n; };
  it('throws or holds, whatever is painted on it', () => {
    for (const skin of ['stripes', 'stars', 'blank'] as const) for (const throws of [true, false]) { const sim = on(skin, throws); drop(sim); expect(thrown(sim, 300) > 0, `${skin} ${throws}`).toBe(throws); }
  });
  it('changes its mind after every landing when it is fickle', () => {
    const sim = on('blank', false, { fickle: true });
    drop(sim); expect(thrown(sim, 60)).toBe(0);
    drop(sim); expect(thrown(sim, 60)).toBe(1);
  });
  it('turns over without changing what it does', () => {
    const sim = new Sim(room(floor3, { drums: [{ block: 'a', skin: 'stripes', throws: true }], traps: [{ when: { after: 0.1 }, actions: [{ do: 'turn', block: 'a', skin: 'stars' }] }] }));
    run(sim, none, 20);
    expect(sim.state.drums[0]).toMatchObject({ skin: 'stars', throws: true });
  });
  const long = ['..P..........................B..', '#'.repeat(32)];
  const float = (sim: Sim, jump: boolean) => { Object.assign(sim.state.player, { y: sim.state.player.y - 240, vy: 0, grounded: false }); run(sim, { ...none, jump }, 25); return sim.state.player.gliding; };
  it('opens the coat when you let go, but only where it is inside out', () => {
    const def = room(long, { insideOut: [[0, 12]] }), wrong = new Sim(def), right = new Sim(def);
    expect([float(wrong, false), float(new Sim(def), true)]).toEqual([true, false]);
    Object.assign(right.state.player, { x: 20 * TILE }); run(right, none, 5);
    expect(right.state.player.inside).toBe(false);
    expect(float(right, false)).toBe(false);
    expect(float(right, true)).toBe(true);
  });
  it('never changes the coat in the air, and refuses a room where it would', () => {
    const sim = new Sim(room(long, { insideOut: [[0, 12]] }));
    Object.assign(sim.state.player, { x: 20 * TILE, y: sim.state.player.y - 240, grounded: false }); run(sim, none, 5);
    expect(sim.state.player.inside).toBe(true);
    expect(() => parseRoom(room(['..P..........................B..', '##########....##################'], { insideOut: [[0, 12]] }))).toThrow(/coat/);
  });
});

describe('later chapters', () => {
  const flat = ['..P..........................B..', '#'.repeat(32)];
  it('ends a room when the player stops and stands still', () => {
    const sim = new Sim(room(flat, { endless: true, traps: [{ when: { still: 2 }, actions: [{ do: 'finish' }] }] }));
    run(sim, right, 60);
    expect(sim.state.player.still).toBe(0);
    run(sim, none, 100);
    expect(sim.state.status).toBe('playing');
    run(sim, none, 60);
    expect(sim.state.status).toBe('done');
  });
  it('walks an endless place back to its beginning, and never lets the player leave', () => {
    const wide = [`${'.'.repeat(47)}P${'.'.repeat(47)}B`, '#'.repeat(96)];
    const sim = new Sim(room(wide, { endless: true }));
    let wraps = 0;
    for (let i = 0; i < 900; i++) { sim.step(right); wraps += Number(sim.events.some((e) => e.type === 'wrap')); }
    expect(wraps).toBeGreaterThanOrEqual(3);
    expect(sim.state.status).toBe('playing');
  });
  const gap = ['..P..........................B..', '######..........################'];
  it('never lets a companion drop the player', () => {
    const sim = new Sim(room(gap, { companion: true }));
    let caught = 0;
    for (let i = 0; i < 400; i++) { sim.step(right); caught += Number(sim.events.some((e) => e.type === 'caught')); }
    expect(caught).toBeGreaterThan(1);
    expect(sim.state.status).toBe('playing');
    run(sim, none, 90);
    expect(sim.state.player.grounded).toBe(true);
    expect(sim.state.player.x).toBeLessThan(6 * 30);
  });
  it('catches long drops in climbs only when asked to', () => {
    const tall = Array.from({ length: 30 }, (_, y) => (y === 3 ? '..P..........................B..' : y === 4 ? '#####...........................' : y === 29 ? '#'.repeat(32) : '.'.repeat(32)));
    const end = (net: boolean) => {
      const sim = new Sim(room(tall, { climb: true, height: 30 }), 0, { net }), seen: string[] = [];
      for (let i = 0; i < 260; i++) { sim.step(i < 60 ? right : none); seen.push(...sim.events.map((e) => e.type)); }
      return { seen, y: sim.state.player.y / 30 };
    };
    expect(end(true).seen).toContain('caught');
    expect(end(true).y).toBeLessThan(5);
    expect(end(false).seen).toContain('tumble');
    expect(end(false).y).toBeGreaterThan(20);
  });
  it('lets a headwind take hold of an open coat', () => {
    const high = Array.from({ length: 18 }, (_, y) => (y === 2 ? '.................P...........B..' : y === 3 ? `${'.'.repeat(17)}#${'.'.repeat(14)}` : '.'.repeat(32)));
    const fly = (keys: typeof none) => { const sim = new Sim(room(high, { gust: { dir: -1, on: 9, off: 0 } })); run(sim, none, 30); run(sim, { ...none, left: true }, 14); run(sim, keys, 50); return sim.state.player.x; };
    expect(fly({ ...none, jump: true })).toBeLessThan(fly(none) - 60);
  });
  it('keeps a gust back while he is in the air, and lets it blow once he has landed', () => {
    const flat = Array.from({ length: 18 }, (_, y) => (y === 16 ? '..P..........................B..' : y === 17 ? '#'.repeat(32) : '.'.repeat(32)));
    const from = (wait: number) => {
      const sim = new Sim(room(flat, { gust: { dir: -1, on: 1, off: 1 } })), jump = { left: false, right: true, jump: true };
      run(sim, none, wait);
      const calm = !sim.gustAt().on; let blew = false, least = Infinity;
      sim.step(jump);
      while (!sim.state.player.grounded) { sim.step(jump); blew ||= sim.gustAt().on; least = Math.min(least, sim.state.player.vx); }
      run(sim, none, 2);
      return { calm, blew, least, after: sim.gustAt().on };
    };
    for (let wait = 1; wait < 59; wait++) expect(from(wait), `set off after ${wait}`).toMatchObject({ calm: true, blew: false });
    expect(from(55).after).toBe(true);
    // just as it gets up: spared. Well into it: not
    const speed = (wait: number) => { const sim = new Sim(room(flat, { gust: { dir: -1, on: 2, off: 1 } })); run(sim, none, wait); run(sim, { left: false, right: true, jump: true }, 40); return sim.state.player.vx; };
    expect(speed(65)).toBeGreaterThan(speed(100) + 40);
  });
});

it('puts a ledge back on a climb, but never on top of the player', () => {
  const def: RoomDef = {
    id: 'back', chapter: 3, map: ['................................', '..P...........................B.', '..aaa...........................', '................................', '################################'],
    traps: [{ when: { landOn: 'a' }, repeat: 1, actions: [{ do: 'drop', block: 'a', delay: 0.1, back: 1 }] }],
  };
  const sim = new Sim(def), a = () => sim.state.blocks[0]!, y = a().y, idle = { left: false, right: false, jump: false };
  for (let i = 0; i < 20; i++) sim.step(idle);
  expect(a().solid).toBe(false);
  for (let i = 0; i < 90; i++) sim.step(idle);
  expect(a()).toMatchObject({ solid: true, dropping: false, y });
  expect(sim.state.player.y).toBeGreaterThan(y);
});
it('makes him lose his way in the dark, unless he is beside a lamp or his own lantern', () => {
  const def: RoomDef = { id: 'dark', chapter: 4, map: ['.............P................B.', '################################'], benches: [{ x: 3, y: 16 }], hazards: [{ id: 'd', look: 'dark', x: 0, y: 0, w: 32, secs: 1, waits: true }], traps: [{ when: { after: 0 }, actions: [{ do: 'strike', hazard: 'd' }] }] };
  const end = (sim: Sim) => { for (let i = 0; i < 150; i++) sim.step({ left: false, right: false, jump: false }); return sim.state.status; };
  expect(end(new Sim(def, 1))).toBe('fallen');
  expect(end(new Sim(def, 1, { bench: 0 }))).toBe('playing');
  expect(end(new Sim(def, 1, { lanterns: [{ x: 13.5 * TILE, y: 16 * TILE }] }))).toBe('playing');
});
it('goes dark once on the way past, and not again for somebody who starts from the bench beyond it', () => {
  const def = (x: number): RoomDef => ({ id: 'dark', chapter: 4, map: ['..P..........................B..', '################################'], benches: [{ x: 10, y: 16 }], hazards: [{ id: 'd', look: 'dark', x: 5, y: 0, w: 20, secs: 9, waits: true }], traps: [{ trick: true, when: { enter: { x, y: 0, w: 1, h: 90 } }, actions: [{ do: 'strike', hazard: 'd' }] }] });
  const dark = (x: number, bench: number) => { const sim = new Sim(def(x), 1, { bench }); let seen = false; for (let i = 0; i < 150; i++) { sim.step({ left: false, right: sim.state.player.x < 18 * TILE, jump: false }); seen ||= sim.events.some((e) => e.type === 'strike'); } return seen; };
  expect(dark(9.6, -1)).toBe(true);
  expect(dark(9.6, 0)).toBe(false);
  expect(dark(14, 0)).toBe(true);
});
it('moves a trick from one try to the next', () => {
  const def: RoomDef = { id: 'turn', chapter: 2, map: ['..P...........................B.', '..aaa###########################'], traps: [{ when: { landOn: 'a' }, attempts: { of: 2, is: 1 }, actions: [{ do: 'drop', block: 'a' }] }] };
  for (const attempt of [0, 1, 2, 3]) {
    const sim = new Sim(def, attempt);
    for (let i = 0; i < 5; i++) sim.step({ left: false, right: false, jump: false });
    expect(sim.state.blocks[0]!.solid, `try ${attempt}`).toBe(attempt % 2 === 0);
  }
});
it('keeps its surprises back while an important line is said, but only the first time', () => {
  const def: RoomDef = { id: 'hush', chapter: 1, hush: { story: 2 }, opening: { 0: 'story' }, map: ['..P..........................B..', '######aaa#######################'], traps: [{ trick: true, when: { landOn: 'a' }, actions: [{ do: 'drop', block: 'a' }] }] };
  const end = (attempt: number, heard?: Set<string>) => { const sim = new Sim(def, attempt, heard ? { heard } : {}); for (let i = 0; i < 100; i++) sim.step({ left: false, right: sim.state.player.x < 7 * TILE, jump: false }); return sim.state.status; };
  expect(end(0, new Set())).toBe('playing');
  expect(end(0, new Set(['story']))).toBe('fallen');
  expect(end(1, new Set())).toBe('fallen');
  // enough is enough
  expect([end(5), end(6)]).toEqual(['fallen', 'playing']);
});
it('never loses a throw to a lantern', () => {
  const def: RoomDef = { id: 'lit', chapter: 1, height: 18, drums: [{ block: 'a', skin: 'stripes', throws: true }], map: ['............................B...', '...P............................', '..aaa...........................'], traps: [] };
  const top = (lanterns: { x: number; y: number }[]) => { const sim = new Sim(def, 1, { lanterns }); let y = 1e9; for (let i = 0; i < 60; i++) { sim.step({ left: false, right: false, jump: false }); y = Math.min(y, sim.state.player.y); } return y; };
  expect(top([{ x: 105, y: 17 * TILE - 56 }])).toBeLessThanOrEqual(top([]) + 1);
});
it('can be drawn a moment before a hazard has set off', () => {
  for (const look of ['dark', 'mallet', 'ball', 'word', 'roller'] as const) expect(spotOf({ id: 'h', look, x: 5, y: 5, r: 4, dx: 2, secs: 1.5, waits: true }, -0.01)!.k, look).toBe(0);
});
