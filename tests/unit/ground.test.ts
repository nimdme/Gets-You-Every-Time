import { describe, expect, it } from 'vitest';
import { bake, mixOf, type Layer } from '../../src/audio/air.ts';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { groundOf, looksLikeEdge } from '../../src/core/ground.ts';
import { TILE } from '../../src/core/room.ts';
import { Sim } from '../../src/core/sim.ts';
import type { RoomDef } from '../../src/core/types.ts';

describe('the ground', () => {
  it('never looks or sounds different because it is a trick', () => {
    for (const def of ROOMS) {
      const honest = { ...def, traps: [], unreal: undefined, unseen: undefined, hidden: undefined } as RoomDef;
      for (const b of new Sim(def).room.blocks) for (let x = b.x; x < b.x + b.w; x++) {
        expect(groundOf(def, b.id, x), `${def.id} ${b.id}`).toBe(groundOf(honest, b.id, x));
        if (!def.looks?.[b.id] && !def.words?.[b.id] && !def.drums?.some((d) => d.block === b.id)) expect(groundOf(def, b.id, x), `${def.id} ${b.id}`).toBe(groundOf(def, null, x));
      }
    }
  });
});

describe('an edge', () => {
  // solid floor for four tiles, then a block of three
  const def = { id: 'x', chapter: 1, map: ['............', '............', '............', 'P..........B', '####aaa.....', '####aaa.....', '............', '............'], traps: [] } as RoomDef;
  const at = (more: Partial<RoomDef>, tile: number, on: string | null = null) => { const sim = new Sim({ ...def, ...more }); return looksLikeEdge(sim.def, sim.room, sim.state.blocks, on, tile * TILE, 4 * TILE + (sim.room.rows - def.map.length) * TILE); };
  it('is where the floor ends', () => { expect(at({}, 6.95, 'a')).toBe(1); expect(at({}, 5, 'a')).toBe(0); expect(at({}, 3.95)).toBe(0); });
  it('is not where a floor starts that he would fall through', () => expect(at({ unreal: ['a'] }, 3.95)).toBe(0));
  it('is where a floor starts that nobody can see', () => expect(at({ unseen: ['a'] }, 3.95)).toBe(1));
  it('is not everywhere on a floor that nobody can see', () => expect(at({ unseen: ['a'] }, 5, 'a')).toBe(0));
});

describe('the air', () => {
  it('has something for every room, and only wind where nobody is', () => {
    for (const def of ROOMS) expect(Object.keys(mixOf(def)).length, def.id).toBeGreaterThan(0);
    expect(Object.keys(mixOf(ROOMS.find((r) => r.id === 'nobody')!))).toEqual(['wind']);
  });
  it.each<Layer>(['crickets', 'crowd', 'wind', 'soft', 'water', 'air'])('%s goes round without a click', (layer) => {
    const d = bake(layer), jumps = Array.from(d.subarray(1), (v, i) => Math.abs(v - d[i]!));
    expect(d.every(Number.isFinite)).toBe(true);
    expect(Math.abs(d[0]! - d.at(-1)!)).toBeLessThanOrEqual(jumps.reduce((a, b) => Math.max(a, b), 0));
    expect(Math.max(...[0, 1, 2, 3].map((k) => Math.abs(d[k * 5000]!)))).toBeLessThan(0.45);
  });
});
