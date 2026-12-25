import { expect, it } from 'vitest';
import { Pace } from '../../src/core/pace.ts';

/** Runs for a while on a machine whose frames take `cost(level)` milliseconds, and lists every change. */
function run(cost: (level: number) => number, frames = 3000) {
  const p = new Pace([2, 1.5, 1]), seen: number[] = [];
  let level = 2;
  for (let i = 0; i < frames; i++) { const n = p.frame(cost(level)); if (n !== null) seen.push((level = n)); }
  return seen;
}

it('leaves a fast machine alone', () => expect(run(() => 16.7)).toEqual([]));
it('forgives a short stumble', () => { let i = 0; expect(run(() => (++i > 300 && i < 390 ? 40 : 16.7))).toEqual([]); });
it('goes down only as far as it has to', () => {
  expect(run((l) => (l === 2 ? 30 : 16.7))).toEqual([1.5]);
  expect(run((l) => 16 * l * l)).toEqual([1.5, 1]);
});
it('undoes a change that did not help, and stops trying', () => expect(run(() => 33.3)).toEqual([1.5, 2]));
it('ignores the time a page was hidden', () => { let i = 0; expect(run(() => (++i % 60 ? 16.7 : 5000))).toEqual([]); });
