/**
 * SPOILERS. What goes missing from the scenery, and what turns up where it does not belong.
 * Nobody mentions most of it. It is there for players who look.
 *
 * Rules:
 * - Scenery only. Never a floor, and never anything that could be mistaken for one.
 * - More is lost in every chapter up to the fourth. In Chapter 5 all of it is back.
 * - Every stray thing belongs in his room, and is found there in the ending (`HOME`).
 * - The watch is in the toaster from Chapter 2 on, before he accuses Wren of taking it.
 */
export type Item = 'cup' | 'kettle' | 'toaster' | 'slippers' | 'phone' | 'clock' | 'chair' | 'bedlamp' | 'specs' | 'stick' | 'umbrella' | 'pills' | 'sock';
export interface Oddity {
  /** How many of the big wheel's twelve cabins are gone. */
  cabs?: number;
  /** Tents and stalls that are gone, or upside down, counted from far to near. */
  gone?: number[]; upside?: number[];
  /** Strings of lights that are gone. Their poles stay. */
  strings?: number[];
  /** Things hanging where a bulb or a cabin should be. */
  bulbs?: Record<number, Item>; cabins?: Record<number, Item>;
  /** The big wheel turns the wrong way. */
  backwards?: boolean;
  /** Things standing about, by tile. With several, it is a different one after each fall. */
  things?: [x: number, y: number, ...items: Item[]][];
}

export const ODDITIES: Record<string, Oddity> = {
  // Hardly anything yet.
  'easy-way': { cabs: 1 },
  'every-trick': { cabs: 1, bulbs: { 10: 'specs' } },

  again: { cabs: 2, things: [[12, 13, 'kettle'], [48, 5, 'toaster']] },
  ducks: { cabs: 3, bulbs: { 8: 'cup' } },
  lake: { cabs: 4, bulbs: { 4: 'sock', 17: 'cup' }, cabins: { 6: 'cup' }, backwards: true, things: [[4, 11, 'phone', 'kettle', 'clock']] },
  'old-bulbs': { cabs: 5, gone: [1], bulbs: { 11: 'specs' }, things: [[4, 12, 'bedlamp', 'umbrella']] },
  'wrong-balloons': { cabs: 5, gone: [1, 5], bulbs: { 5: 'sock' }, things: [[20, 31, 'chair', 'phone'], [27, 22, 'slippers']] },

  'cold-wind': { cabs: 6, gone: [1], things: [[25, 13, 'umbrella', 'stick'], [57, 13, 'stick', 'umbrella']] },
  'the-watch': { cabs: 6, gone: [1], things: [[27, 31, 'clock'], [3, 18, 'pills']] },
  words: { cabs: 7, gone: [1], strings: [2], things: [[83, 13, 'chair'], [87, 13, 'phone']] },
  'big-wheel': { cabs: 8, gone: [1, 4], strings: [2], cabins: { 3: 'chair' }, backwards: true, things: [[30, 47, 'bedlamp'], [5, 64, 'kettle']] },
  // One empty chair, and later a telephone that does not ring.
  nobody: { cabs: 8, gone: [0, 1, 4], strings: [1, 3], things: [[21, 13, 'chair'], [300, 13, 'phone']] },

  'whats-left': { cabs: 9, gone: [1], strings: [1, 3], things: [[53, 13, 'toaster']] },
  ana: { cabs: 10, gone: [1], upside: [0], strings: [0, 2, 3], things: [[25, 13, 'pills', 'cup'], [56, 13, 'slippers', 'phone', 'cup']] },
  'under-snow': { cabs: 10, gone: [0, 1], strings: [0, 2, 3, 4], things: [[4, 12, 'umbrella', 'stick']] },
  'empty-wheel': { cabs: 11, gone: [0, 1], strings: [0, 2, 3, 4, 5], things: [[8, 44, 'chair'], [8, 30, 'clock'], [29, 50, 'bedlamp']] },
  // Everything. The same chair comes round again and again, for anyone who notices they are walking in circles.
  lost: { cabs: 12, gone: [0, 1, 2], strings: [0, 1, 2, 3, 4, 5, 6], things: [[7, 13, 'chair'], [39, 13, 'chair'], [71, 13, 'chair']] },
};

/** Where each of them was all along: x, foot and size in the last room. The clock, the cup and the armchair are part of the room itself. */
export const HOME: Partial<Record<Item, [x: number, y: number, size: number]>> = {
  toaster: [836, 399, 0.62], specs: [880, 399, 0.42], kettle: [776, 293, 0.72], pills: [842, 293, 0.72], phone: [176, 403, 0.62], bedlamp: [216, 403, 0.78], slippers: [782, 512, 0.95], stick: [946, 478, 1.05], umbrella: [928, 478, 0.95], sock: [838, 516, 0.6],
};
