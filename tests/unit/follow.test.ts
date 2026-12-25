import { expect, it } from 'vitest';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { BESIDE, Follower } from '../../src/core/follow.ts';
import { DT, HANG, PLAYER, Sim } from '../../src/core/sim.ts';
import { TILE } from '../../src/core/room.ts';
import type { Input } from '../../src/core/types.ts';
import saved from '../replays.json';
import { expand, type Replay } from '../solver.ts';

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const replays = saved as unknown as Record<string, { attempt: number; replay: Replay }>;
/** Somebody who runs, stops, turns and jumps without looking. */
function clumsy(seed: number, ticks: number): Input[] {
  const random = seeded(seed), out: Input[] = [];
  while (out.length < ticks) {
    const way = random(), jump = random() < 0.45, n = 6 + Math.floor(random() * 50);
    for (let i = 0; i < n; i++) out.push({ left: way < 0.25, right: way > 0.4, jump });
  }
  return out;
}

const together = ROOMS.filter((r) => r.companion);
it.each(together.map((r) => [r.id, r] as const))('in %s the companion always has footing, and never lets go', (id, room) => {
  const plays = [expand(replays[id]!.replay), ...[1, 2, 3, 4, 5, 6].map((n) => clumsy(n, 2400))];
  let catches = 0;
  for (const [n, inputs] of plays.entries()) {
    const sim = new Sim(room), wren = new Follower(), p0 = sim.state.player;
    wren.place(p0.x + PLAYER.w / 2 - BESIDE, p0.y + PLAYER.h);
    let air = 0, calm = 0, turns = 0, face = wren.face;
    for (const [t, input] of inputs.entries()) {
      sim.step(input);
      if (sim.state.status !== 'playing') break;
      const x0 = wren.x, y0 = wren.y;
      wren.update(sim, DT);
      const { player: p, rescue, blocks } = sim.state, where = `${id} play ${n} tick ${t}: wren ${(wren.x / TILE).toFixed(1)},${(wren.y / TILE).toFixed(1)} player ${(p.x / TILE).toFixed(1)},${(p.y / TILE).toFixed(1)}`;
      expect(Math.hypot(wren.x - x0, wren.y - y0), `${where} jumped`).toBeLessThan(36);
      if (wren.hop) expect(air += DT, `${where} hangs in the air`).toBeLessThan(1.1);
      else {
        air = 0;
        const row = sim.room.solid[Math.round(wren.y / TILE)], tile = Math.abs(wren.y % TILE) < 1 && [-9, 0, 9].some((d) => row?.[Math.floor((wren.x + d) / TILE)]);
        expect(tile || blocks.some((b) => b.solid && !b.dropping && Math.abs(b.y - wren.y) < 1 && wren.x > b.x - 10 && wren.x < b.x + b.w + 10), `${where} stands on nothing`).toBe(true);
      }
      if (rescue) {
        if (rescue.t === 1) catches++;
        const inside = sim.room.solid.some((r, y) => r.some((s, x) => s && p.x + 3 < (x + 1) * TILE && p.x + PLAYER.w - 3 > x * TILE && p.y + 3 < (y + 1) * TILE && p.y + PLAYER.h - 3 > y * TILE));
        expect(inside, `${where} is pulled through the ground`).toBe(false);
        if (rescue.t === HANG) { expect(wren.hop, `${where} pulls in mid-air`).toBeNull(); expect(Math.abs(wren.x - rescue.tx - 9), where).toBeLessThan(70); }
      }
      // Once he has stopped, they are beside him and still.
      calm = p.still > 0 && !blocks.some((b) => b.id === p.on && sim.def.orbits) ? calm + 1 : 0;
      if (calm === 120) expect(Math.hypot(wren.x - p.x - 9, wren.y - p.y - PLAYER.h), `${where} was left behind`).toBeLessThan(110);
      if (calm > 120 && wren.face !== face) turns++;
      face = wren.face;
    }
    expect(turns).toBe(0);
  }
  if (!['one-more-ride', 'last-step'].includes(id)) expect(catches).toBeGreaterThan(0);
});
