import type { Hazard, Trap } from '../../core/types.ts';

// Honest ground that isn't. Swaps some # for a block, so it looks just like the floor around it.
// [left, width, block]. The top one in each column, and everything under it. from: only below this row.
export function trick(map: string[], ...pieces: [x: number, w: number, block: string, from?: number][]): string[] {
  const grid = map.map((l) => [...l]);
  for (const [x, w, block, from = 0] of pieces) for (let i = x; i < x + w; i++) {
    let y = from;
    while (y < grid.length && grid[y]![i] !== '#') y++;
    if (y >= grid.length) throw new Error(`No ground at ${i} for "${block}"`);
    for (; y < grid.length && grid[y]![i] === '#'; y++) grid[y]![i] = block;
  }
  return grid.map((r) => r.join(''));
}

/** goes as soon as you stand on it. Jumping still works for a tenth of a second after that */
export const gives = (block: string, delay = 0.05, attempts?: Trap['attempts']): Trap => ({ trick: true, when: { landOn: block }, ...(attempts && { attempts }), actions: [{ do: 'drop', block, delay }] });
/** goes before you get there */
export const goes = (block: string, x: number, w = 1, attempts?: Trap['attempts']): Trap => ({ trick: true, when: { enter: { x, y: 0, w, h: 90 } }, ...(attempts && { attempts }), actions: [{ do: 'drop', block }] });
/** one gives way on one try and the other on the next. What you learned last time is wrong this time */
export const turns = (a: string, b: string, delay = 0.12): Trap[] => [gives(a, delay, { of: 2, is: 0 }), gives(b, delay, { of: 2, is: 1 })];
/** two drums, one choice: standing on one makes the other fall. Not a trick, it always happens */
export const either = (a: string, b: string): Trap[] => [[a, b], [b, a]].map(([on, other]) => ({ when: { landOn: on! }, actions: [{ do: 'drop', block: other! }] }));
/** for climbs, where nobody starts again: it comes back */
export const returns = (block: string, delay = 0.3): Trap => ({ trick: true, when: { landOn: block }, repeat: 1, actions: [{ do: 'drop', block, delay, back: 2.2 }] });

/** sets a hazard off when he comes past x. line: what is said the first time, about what it is and how to get by */
export const strikes = (hazard: string, x: number, line?: string): Trap => ({ trick: true, when: { enter: { x, y: 0, w: 1, h: 90 } }, actions: [{ do: 'strike', hazard }, ...(line ? [{ do: 'say' as const, line, wait: true }] : [])] });
/** the same for something that never stops, as he passes x */
export const warns = (line: string, x: number): Trap => ({ when: { enter: { x, y: 0, w: 1, h: 90 } }, actions: [{ do: 'say', line, wait: true }] });

const waits = true;
/** always there, and easy to see */
export const nails = (id: string, x: number, y: number, w: number, down = false): Hazard => ({ id, look: 'nails', x, y, w, secs: 1, ...(down && { down }) });
/** in the floor until something sets them off */
export const loose = (id: string, x: number, y: number, w: number): Hazard => ({ id, look: 'nails', x, y, w, secs: 1, waits });
/** held up ahead until it comes down. One swing a try, then it hangs still: whoever waits gets past. Leave 5 tiles of floor before it */
export const mallet = (id: string, x: number, y: number, r = 4.4, secs = 2.8): Hazard => ({ id, look: 'mallet', x, y, r, arc: 1.25, secs, waits });
/** one word, dropped or thrown at him */
export const word = (id: string, text: string, x: number, y: number, more: Partial<Hazard>): Hazard => ({ id, look: 'word', text, x, y, w: text.length * 0.62, h: 0.9, secs: 1.1, waits, ...more });
/** the big clock, from x to `to` */
export const roller = (id: string, x: number, to: number, speed: number): Hazard => ({ id, look: 'roller', x, y: 0, dx: to - x, secs: (to - x) / speed, waits });
/** the light goes, or the snow closes in. secs: how long he has */
export const dark = (id: string, x: number, w: number, secs = 1.5): Hazard => ({ id, look: 'dark', x, y: 0, w, secs, waits });
