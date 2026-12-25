import { build } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';

/** A headwind. For the first time, opening the coat makes things worse. */
export const coldWind: RoomDef = {
  id: 'cold-wind', chapter: 3,
  map: build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 7, '#', 4], [10, 14, 4, '#'], [18, 13, 3, '#'], [24, 14, 8, '#', 4],
    [36, 14, 3, '#'], [42, 13, 3, '#'], [48, 14, 3, '#'], [54, 14, 10, '#', 4], [60, 13, 1, 'B'],
  ]),
  gust: { dir: -1, on: 1.5, off: 2 },
  benches: [{ x: 29, y: 13 }],
  opening: { 0: 'wind.start' },
  traps: [],
};

/** The inside of a watch. */
export const theWatch: RoomDef = {
  id: 'the-watch', chapter: 3, height: 36,
  map: build(32, 36, [
    [3, 31, 1, 'P'], [0, 32, 32, '#', 4], [22, 19, 10, '#'], [0, 19, 8, '#'], [12, 5, 8, '#'], [17, 4, 1, 'B'],
    [1, 28, 3, 'a'], [5, 28, 3, 'b'], [27, 28, 3, 'c'], [1, 10, 3, 'd'], [5, 10, 3, 'e'], [27, 10, 3, 'f'],
  ]),
  orbits: [
    { block: 'a', x: 16, y: 24, r: 5.5, secs: 11 }, { block: 'b', x: 16, y: 24, r: 5.5, secs: 11, phase: 1 / 3 }, { block: 'c', x: 16, y: 24, r: 5.5, secs: 11, phase: 2 / 3 },
    { block: 'd', x: 16, y: 12, r: 5.5, secs: 11, phase: 0.5 }, { block: 'e', x: 16, y: 12, r: 5.5, secs: 11, phase: 0.5 + 1 / 3 }, { block: 'f', x: 16, y: 12, r: 5.5, secs: 11, phase: 0.5 + 2 / 3 },
  ],
  opening: { 0: 'watch.start' },
  traps: [
    { when: { enter: { x: 20, y: 15, w: 12, h: 4 } }, actions: [{ do: 'say', line: 'watch.took' }] },
    { when: { enter: { x: 0, y: 15, w: 9, h: 4 } }, actions: [{ do: 'say', line: 'watch.took' }] },
  ],
};

const crumble = (block: string, delay = 0.6) => ({ when: { landOn: block }, actions: [{ do: 'drop' as const, block, delay }] });
/** The things that were said, big enough to stand on, and none of them hold. One does. */
export const words: RoomDef = {
  id: 'words', chapter: 3,
  map: build(96, 18, [
    [2, 13, 1, 'P'], [0, 14, 6, '#', 4], [8, 14, 5, 'a'], [16, 13, 6, 'b'], [25, 14, 9, 'c'], [37, 13, 9, 'd'], [49, 14, 7, '#', 4],
    [59, 13, 5, 'e'], [67, 14, 9, 'f'], [79, 14, 17, '#', 4], [90, 13, 1, 'B'],
  ]),
  words: { a: 'THIEF', b: 'GET OUT', c: 'WHO ARE YOU', d: "DON'T TOUCH ME", e: 'SORRY', f: "I DIDN'T MEAN IT" },
  benches: [{ x: 51, y: 13 }],
  pictures: [{ id: 'torn', x: 54, y: 13 }],
  opening: { 0: 'words.start' },
  traps: [
    crumble('a'), crumble('b'), crumble('c'), crumble('d'), crumble('f', 0.8),
    { when: { enter: { x: 50, y: 8, w: 6, h: 6 } }, actions: [{ do: 'say', line: 'words.angry', wait: true }] },
    { when: { landOn: 'e' }, actions: [{ do: 'say', line: 'words.held' }] },
  ],
};

/** The first big climb. There is always ground below, so a fall costs only the way back up. */
export const bigWheel: RoomDef = {
  id: 'big-wheel', chapter: 3, height: 84, climb: true,
  map: build(32, 84, [
    [2, 79, 1, 'P'], [0, 80, 32, '#', 4],
    [6, 78, 5, '#'], [11, 76, 2, '#'], [13, 75, 4, '#'], [20, 73, 4, '#'], [26, 71, 6, '#'], [19, 69, 4, '#'], [12, 67, 4, '#'], [2, 65, 11, '#'],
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
    { when: { enter: { x: 23, y: 43, w: 9, h: 5 } }, actions: [{ do: 'say', line: 'climb.mid', wait: true }] },
    { when: { enter: { x: 2, y: 3, w: 8, h: 4 } }, actions: [{ do: 'say', line: 'climb.top' }] },
  ],
};

/**
 * Nobody speaks, for a long time. He passes everything the voice used to joke about: the
 * floor that falls, the horses, the duck, a drawing, a silly sign. The player should wait
 * for a remark each time, and not get one. Days go by, and it starts to snow.
 * It must stay long. Coming back only means something if the voice has been missed.
 */
export const nobody: RoomDef = {
  id: 'nobody', chapter: 3, quiet: true, height: 20, water: 15,
  map: build(352, 20, [
    [2, 13, 1, 'P'], [0, 14, 30, '#', 6], [34, 14, 16, '#', 6], [50, 14, 3, 't', 6], [53, 14, 27, '#', 6],
    [82, 13, 2, 'f'], [86, 13, 2, 'g'], [90, 13, 2, 'h'], [94, 14, 57, '#', 6],
    [152, 14, 3, 'd'], [181, 14, 35, '#', 6],
    [220, 14, 3, '#'], [228, 13, 3, '#'], [236, 14, 3, '#'], [244, 14, 108, '#', 6], [346, 13, 1, 'B'],
  ]),
  looks: { f: 'horse', g: 'horse', h: 'horse', d: 'duck' },
  loops: [
    { block: 'f', dx: 0, dy: -1.6, secs: 2.6 },
    { block: 'g', dx: 0, dy: -1.6, secs: 2.6, phase: 0.33 },
    { block: 'h', dx: 0, dy: -1.6, secs: 2.6, phase: 0.66 },
    // The only one left on the lake, and in no hurry. It is on its way back when he comes from the bench.
    { block: 'd', dx: 24, dy: 0, secs: 18, phase: 0.5 },
  ],
  hours: [[0, 0.75], [60, 0.95], [96, 0.3], [130, 0], [165, 0.55], [190, 0.95], [225, 0.3], [250, 0.1], [300, 0.8], [351, 1]],
  snowfall: [176, 260],
  signs: [{ id: 'hard', x: 122.5, y: 11, text: 'HARD WAY →' }],
  pictures: [{ id: 'build', x: 72, y: 13 }, { id: 'fish', x: 197, y: 13 }],
  benches: [{ x: 41, y: 13 }, { x: 104, y: 13 }, { x: 186, y: 13 }, { x: 262, y: 13 }],
  traps: [{ when: { landOn: 't' }, actions: [{ do: 'drop', block: 't', delay: 0.1 }] }],
};
