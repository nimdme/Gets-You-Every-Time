import { describe, expect, it } from 'vitest';
import { parseRoom, screens } from '../../src/core/room.ts';
import { freshSave, loadSave, writeSave } from '../../src/core/save.ts';
import { PLAYER, Sim } from '../../src/core/sim.ts';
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
  it('survives damaged or out-of-range data', () => {
    expect(loadSave(store('{oops'), 5)).toEqual(freshSave());
    expect(loadSave(store('{"version":1,"room":99,"falls":-3,"settings":{"music":"loud"}}'), 5)).toMatchObject({ room: 4, falls: 0, settings: { music: 0.6 } });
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
    const high = Array.from({ length: 18 }, (_, y) => (y === 2 ? '..............P..............B..' : '.'.repeat(32)));
    const fly = (keys: typeof none) => { const sim = new Sim(room(high, { gust: { dir: -1, on: 9, off: 0 } })); run(sim, keys, 50); return sim.state.player.x; };
    expect(fly({ ...none, jump: true })).toBeLessThan(fly(none) - 60);
  });
});
