// Background only! Nothing here should look like something you can stand on.
export type Item = 'cup' | 'kettle' | 'toaster' | 'slippers' | 'phone' | 'clock' | 'chair' | 'bedlamp' | 'specs' | 'stick' | 'umbrella' | 'pills' | 'sock';
export interface Oddity {
  // how many of the 12 cabins are missing
  cabs?: number;
  // counted from the back
  gone?: number[]; upside?: number[];
  strings?: number[];
  bulbs?: Record<number, Item>; cabins?: Record<number, Item>;
  backwards?: boolean;
  // in tiles. If there are a few items, you get a different one after each fall
  things?: [x: number, y: number, ...items: Item[]][];
}

export const ODDITIES: Record<string, Oddity> = {
  'easy-way': { cabs: 1 },
  drums: { cabs: 1 },
  'every-trick': { cabs: 1, bulbs: { 10: 'specs' } },

  again: { cabs: 2, things: [[12, 13, 'kettle'], [48, 5, 'toaster']] },
  ducks: { cabs: 3, bulbs: { 8: 'cup' } },
  lake: { cabs: 4, bulbs: { 4: 'sock', 17: 'cup' }, cabins: { 6: 'cup' }, backwards: true, things: [[4, 11, 'phone', 'kettle', 'clock']] },
  'old-bulbs': { cabs: 5, gone: [1], bulbs: { 11: 'specs' }, things: [[4, 12, 'bedlamp', 'umbrella']] },
  'by-heart': { cabs: 5, gone: [1], bulbs: { 6: 'cup' }, things: [[26, 13, 'kettle', 'phone']] },
  'wrong-drums': { cabs: 5, gone: [1], bulbs: { 9: 'cup' }, things: [[60, 12, 'umbrella', 'stick']] },
  'wrong-balloons': { cabs: 5, gone: [1, 5], bulbs: { 5: 'sock' }, things: [[1, 31, 'chair', 'phone'], [26, 22, 'slippers']] },

  'cold-wind': { cabs: 6, gone: [1], things: [[25, 13, 'umbrella', 'stick'], [57, 13, 'stick', 'umbrella']] },
  'the-watch': { cabs: 6, gone: [1], things: [[30, 9, 'clock'], [64, 8, 'pills']] },
  words: { cabs: 7, gone: [1], strings: [2], things: [[83, 13, 'chair'], [93, 13, 'phone']] },
  'big-wheel': { cabs: 8, gone: [1, 4], strings: [2], cabins: { 3: 'chair' }, backwards: true, things: [[30, 47, 'bedlamp'], [5, 64, 'kettle']] },
  nobody: { cabs: 8, gone: [0, 1, 4], strings: [1, 3], things: [[22, 19, 'chair'], [299, 12, 'clock'], [523, 19, 'chair'], [554, 19, 'phone']] },

  'whats-left': { cabs: 9, gone: [1], strings: [1, 3], things: [[53, 13, 'toaster']] },
  ana: { cabs: 10, gone: [1], upside: [0], strings: [0, 2, 3], things: [[25, 13, 'pills', 'cup'], [56, 13, 'slippers', 'phone', 'cup']] },
  'under-snow': { cabs: 10, gone: [0, 1], strings: [0, 2, 3, 4], things: [[4, 12, 'umbrella', 'stick']] },
  'inside-out': { cabs: 10, gone: [0, 1], strings: [0, 2, 3, 4], things: [[44, 12, 'slippers', 'umbrella']] },
  'empty-wheel': { cabs: 11, gone: [0, 1], strings: [0, 2, 3, 4, 5], things: [[8, 44, 'chair'], [8, 30, 'clock'], [29, 50, 'bedlamp']] },
  lost: { cabs: 12, gone: [0, 1, 2], strings: [0, 1, 2, 3, 4, 5, 6], things: [[7, 13, 'chair'], [39, 13, 'chair'], [71, 13, 'chair']] },
};

export const HOME: Partial<Record<Item, [x: number, y: number, size: number]>> = {
  toaster: [836, 399, 0.62], specs: [880, 399, 0.42], kettle: [776, 293, 0.72], pills: [842, 293, 0.72], phone: [176, 403, 0.62], bedlamp: [216, 403, 0.78], slippers: [782, 512, 0.95], stick: [946, 478, 1.05], umbrella: [928, 478, 0.95], sock: [838, 516, 0.6],
};
