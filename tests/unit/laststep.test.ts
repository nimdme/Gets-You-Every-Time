import { expect, it } from 'vitest';
import { lastStep } from '../../src/content/rooms/visiting.ts';
import { PLAYER, Sim } from '../../src/core/sim.ts';

it('starts the ending with him standing on the step, whatever is pressed and whenever', () => {
  // Every moment to jump, short and long, once or again and again, letting go or not.
  for (let first = 0; first < 150; first++) for (const hold of [2, 10, 40]) for (const again of [0, 1, 13, 25]) for (const stop of [0, 1]) {
    const sim = new Sim(lastStep), name = JSON.stringify({ first, hold, again, stop });
    for (let t = 0; t < 900 && sim.state.status === 'playing'; t++) {
      const k = t - first, jump = k >= 0 && (again ? k % (hold + again) < hold : k < hold);
      sim.step({ left: false, right: !(stop && sim.state.stay), jump });
    }
    const p = sim.state.player, step = sim.state.blocks.find((b) => b.id === 'a')!;
    expect(sim.state.status, name).toBe('done');
    expect(p.grounded && p.on === 'a', name).toBe(true);
    expect(Math.abs(p.y + PLAYER.h - step.y), name).toBeLessThan(0.01);
    expect(p.x >= step.x && p.x + PLAYER.w <= step.x + step.w, name).toBe(true);
  }
});
