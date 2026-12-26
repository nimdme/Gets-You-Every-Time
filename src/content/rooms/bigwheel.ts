import { build } from '../../core/room.ts';
import type { Orbit, RoomDef } from '../../core/types.ts';
import { dark, gives, loose, returns, strikes, trick, turns, word, warns } from './tricks.ts';

export const coldWind: RoomDef = {
  id: 'cold-wind', chapter: 3,
  // the first one goes over the head of anybody who stands still, and comes apart over the gap, never where he starts
  hazards: [word('a', 'LIAR', 30, 11, { dx: -22.4, secs: 3.1, every: 3.5, phase: 0.5, waits: undefined }), word('b', 'THIEF', 61, 9.5, { dy: 4.5 }), word('c', 'GET OUT', 23.6, 5, { dy: 9 })],
  map: trick(build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 7, '#', 4], [10, 14, 4, '#'], [18, 13, 3, '#'], [24, 14, 8, '#', 4],
    [36, 14, 3, '#'], [42, 13, 3, '#'], [48, 14, 3, '#'], [54, 14, 10, '#', 4], [60, 13, 1, 'B'],
  ]), [42, 3, 'd'], [48, 3, 'e']),
  gust: { dir: -1, on: 1.5, off: 2 },
  benches: [{ x: 29, y: 13 }],
  opening: { 0: 'wind.start' },
  traps: [
    ...turns('d', 'e', 0.2), strikes('b', 55.6), strikes('c', 19.6), warns('meet.words', 4),
  ],
};

// Inside the watch. One cog lifts you, two turn against each other, and then come the hands, which move in ticks.
// Everybody crosses both ledges, so nobody misses what is said there.
const wheel = (blocks: string, x: number, y: number, r: number, secs: number, more: Partial<Orbit> = {}): Orbit[] =>
  [...blocks].map((block, i) => ({ block, x, y, r, secs, phase: i / blocks.length, ...more }));
export const theWatch: RoomDef = {
  id: 'the-watch', chapter: 3, height: 24,
  hazards: [{ id: 'p', look: 'pendulum', x: 29.3, y: 3, r: 6, arc: 1.1, secs: 4.5, every: 4.5, phase: 0.5 }],
  map: trick(build(96, 24, [
    [3, 15, 1, 'P'], [0, 16, 9, '#', 8], [24, 10, 9, '#', 14], [59, 9, 8, '#', 15], [86, 9, 10, '#', 15], [92, 8, 1, 'B'],
    [10, 13, 3, 'a'], [14, 8, 3, 'b'], [19, 13, 3, 'c'], [34, 12, 3, 'd'], [38, 7, 3, 'e'], [42, 12, 3, 'f'],
    [46, 11, 3, 'g'], [50, 16, 3, 'h'], [54, 11, 3, 'i'], [68, 10, 3, 'j'], [74, 3, 3, 'k'], [80, 10, 3, 'l'],
  ]), [88, 3, 'o']),
  orbits: [
    ...wheel('abc', 15.8, 13.5, 5, 9),
    ...wheel('def', 39.6, 12, 4.5, 9), ...wheel('ghi', 52.2, 12, 4.5, 9, { back: true }),
    ...wheel('jkl', 76, 10.5, 6.5, 12, { ticks: 12 }),
  ],
  benches: [{ x: 25, y: 9 }, { x: 61, y: 8 }],
  opening: { 0: 'watch.start' },
  traps: [
    gives('o', 0.1), warns('meet.pendulum', 19),
    { when: { enter: { x: 23, y: 0, w: 10, h: 24 } }, actions: [{ do: 'say', line: 'watch.took', wait: true }] }],
};

const crumble = (block: string, delay = 0.6) => ({ when: { landOn: block }, actions: [{ do: 'drop' as const, block, delay }] });
export const words: RoomDef = {
  id: 'words', chapter: 3,
  hazards: [word('w', 'LIAR', 54.6, 6, { dy: 8 }), word('x', 'THIEF', 82, 4, { dy: 10 }), word('y', 'GO AWAY', 85.5, 4, { dy: 10 })],
  map: trick(build(96, 18, [
    [2, 13, 1, 'P'], [0, 14, 6, '#', 4], [8, 14, 5, 'a'], [16, 13, 6, 'b'], [25, 14, 9, 'c'], [37, 13, 9, 'd'], [49, 14, 7, '#', 4],
    [59, 13, 5, 'e'], [67, 14, 9, 'f'], [79, 14, 17, '#', 4], [90, 13, 1, 'B'],
  ]), [79, 2, 'k']),
  words: { a: 'THIEF', b: 'GET OUT', c: 'WHO ARE YOU', d: "DON'T TOUCH ME", e: 'SORRY', f: "I DIDN'T MEAN IT" },
  benches: [{ x: 51, y: 13 }],
  pictures: [{ id: 'torn', x: 54, y: 13 }],
  opening: { 0: 'words.start' },
  traps: [
    gives('k'), strikes('w', 49.4), strikes('x', 78.4), strikes('y', 81.7),
    // long enough to read what was said while it shakes (RoomScene.shout)
    ...[...'abcdf'].map((w) => crumble(w, 2)),
    { when: { enter: { x: 50, y: 8, w: 6, h: 6 } }, actions: [{ do: 'say', line: 'words.angry', wait: true }] },
    { when: { landOn: 'e' }, actions: [{ do: 'focus', block: 'e', line: 'words.held' }] },
  ],
};

export const bigWheel: RoomDef = {
  id: 'big-wheel', chapter: 3, height: 84, climb: true,
  map: build(32, 84, [
    [2, 79, 1, 'P'], [0, 80, 32, '#', 4],
    [6, 78, 5, '#'], [11, 76, 2, '#'], [13, 75, 4, '#'], [20, 73, 4, 'm'], [26, 71, 6, '#'], [19, 69, 4, '#'], [12, 67, 4, 'n'], [2, 65, 11, '#'],
    [1, 60, 3, 'a'], [1, 57, 3, 'b'], [1, 54, 3, 'c'], [1, 51, 3, 'd'], [23, 48, 9, '#'],
    [16, 33, 6, '#'], [9, 33, 3, 'g'], [1, 27, 5, '#'],
    [9, 25, 3, '#'], [15, 23, 3, '#'], [19, 21, 3, '#'], [22, 19, 10, '#'], [28, 14, 3, 'e'], [28, 11, 3, 'f'], [28, 8, 3, 'h'],
    [2, 7, 8, '#'], [4, 6, 1, 'B'],
  ]),
  looks: { a: 'gondola', b: 'gondola', c: 'gondola', d: 'gondola', e: 'gondola', f: 'gondola', h: 'gondola', g: 'boat' },
  orbits: [
    ...['a', 'b', 'c', 'd'].map((block, i) => ({ block, x: 17, y: 55.5, r: 7, secs: 15, phase: i / 4 })),
    ...['e', 'f', 'h'].map((block, i) => ({ block, x: 16, y: 12, r: 5, secs: 12, phase: i / 3 })),
  ],
  loops: [{ block: 'g', dx: -2, dy: -5, secs: 5 }],
  winds: [{ x: 25, y: 32, w: 4, h: 16 }],
  opening: { 0: 'climb.start' },
  traps: [
    ...[...'mn'].map((b) => returns(b)),
    { when: { enter: { x: 23, y: 43, w: 9, h: 5 } }, actions: [{ do: 'say', line: 'climb.mid', wait: true }] },
    { when: { enter: { x: 2, y: 3, w: 8, h: 4 } }, actions: [{ do: 'say', line: 'climb.top' }] },
  ],
};

// Everything he has been through so far, in the same order, shut for the winter. Nobody says a word about any of it.
// Each part is a little harder than it was when somebody was there to help. Everything that moves repeats within
// 16 seconds, which the solver counts on.
export const nobody: RoomDef = {
  id: 'nobody', chapter: 3, quiet: true, height: 26, water: 21,
  hazards: [loose('n', 226, 20, 2), dark('d', 322, 22, 1.5)],
  map: trick(build(576, 26, [
    // the floor that falls, and the second one that everybody forgets
    [2, 19, 1, 'P'], [0, 20, 30, '#', 6], [34, 20, 18, '#', 6], [52, 20, 3, 't', 6], [55, 20, 4, '#', 6], [59, 20, 4, 'u', 6], [63, 20, 9, '#', 6],
    // the horses
    [75, 19, 2, 'f'], [81, 19, 2, 'g'], [87, 19, 2, 'h'], [93, 19, 2, 'i'], [99, 19, 2, 'j'], [104, 20, 38, '#', 6],
    // two ducks that only just meet
    [143, 20, 3, 'd'], [171, 20, 3, 'e'], [198, 20, 30, '#', 6],
    // old bulbs
    [231, 19, 3, 'k'], [238, 18, 3, 'l'], [245, 17, 3, 'm'], [251, 18, 3, 'n'],
    // once round the wheel, on his own, and a long way down
    [258, 17, 6, '#', 9], [264, 15, 4, '#', 11], [268, 13, 7, '#', 13], [276, 12, 3, 'a'], [283, 5, 3, 'b'], [291, 12, 3, 'c'], [283, 23, 3, 'o'], [295, 13, 9, '#', 13],
    [317, 20, 29, '#', 6],
    // the wind
    [349, 19, 3, '#'], [356, 18, 3, '#'], [364, 19, 3, '#'], [371, 17, 3, '#'], [379, 19, 3, '#'], [386, 20, 28, '#', 6],
    // what was said. One of them still holds
    [417, 20, 5, 'p'], [425, 19, 4, 'q'], [433, 19, 6, 'v'], [443, 20, 4, 'r'], [451, 19, 4, 's'],
    // and then nothing at all
    [458, 20, 118, '#', 6], [570, 19, 1, 'B'],
  ]), [104, 2, 'w'], [386, 2, 'z']),
  looks: { f: 'horse', g: 'horse', h: 'horse', i: 'horse', j: 'horse', d: 'duck', e: 'duck', a: 'gondola', b: 'gondola', c: 'gondola', o: 'gondola' },
  words: { v: 'SORRY' },
  loops: [
    ...['f', 'g', 'h', 'i', 'j'].map((block, i) => ({ block, dx: 0, dy: -2.4, secs: 3.2, phase: (i * 0.4) % 1 })),
    { block: 'd', dx: 22, dy: 0, secs: 16 }, { block: 'e', dx: 22, dy: 0, secs: 16, phase: 0.5 },
  ],
  blinks: ['k', 'l', 'm', 'n'].map((block, i) => ({ block, on: 2.5, off: 1.5, phase: 1 - i * 0.22 })),
  orbits: wheel('aboc', 285, 12.5, 7.5, 16),
  gust: { dir: -1, on: 1.5, off: 2.5, between: [328, 386] },
  hours: [[0, 0.7], [60, 0.95], [104, 0.35], [140, 0], [172, 0.5], [205, 0.95], [256, 1], [300, 1], [320, 0.5], [345, 0.1], [385, 0.6], [415, 0.95], [456, 0.4], [480, 0], [505, 0.7], [525, 1], [548, 0.35], [575, 0.9]],
  snowfall: [296, 420],
  signs: [{ id: 'hard', x: 134.5, y: 17, text: 'HARD WAY →' }],
  pictures: [{ id: 'build', x: 121, y: 19 }, { id: 'fish', x: 211, y: 19 }, { id: 'hat', x: 397, y: 19 }],
  benches: [{ x: 38, y: 19 }, { x: 106, y: 19 }, { x: 200, y: 19 }, { x: 270, y: 12 }, { x: 320, y: 19 }, { x: 389, y: 19 }, { x: 461, y: 19 }],
  scenery: [
    { id: 'booth', x: 12, y: 19 }, { id: 'posts', x: 45, y: 19 }, { id: 'drum', x: 67, y: 19 }, { id: 'carousel', x: 114, y: 19 }, { id: 'crates', x: 128, y: 19 },
    { id: 'stall', x: 205, y: 19 }, { id: 'posts', x: 219, y: 19 }, { id: 'wagon', x: 332, y: 19 }, { id: 'snowman', x: 340, y: 19 },
    { id: 'crates', x: 403, y: 19, flip: true }, { id: 'stall', x: 472, y: 19 }, { id: 'snowman', x: 490, y: 19, flip: true }, { id: 'wagon', x: 508, y: 19, flip: true }, { id: 'posts', x: 536, y: 19 },
  ],
  traps: [
    gives('w'), strikes('n', 224.6), strikes('d', 327), gives('z'),
    ...['t', 'u'].map((block) => ({ when: { landOn: block }, actions: [{ do: 'drop' as const, block, delay: 0.1 }] })),
    crumble('p', 0.5), crumble('q', 0.5), crumble('r', 0.45), crumble('s', 0.45),
  ],
};
