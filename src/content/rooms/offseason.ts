import { build } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';
import { dark, gives, loose, returns, strikes, trick, turns } from './tricks.ts';

export const whatsLeft: RoomDef = {
  id: 'whats-left', chapter: 4, fog: 8,
  hazards: [dark('d', 47, 13, 1.3)],
  map: trick(build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 9, '#', 4], [12, 14, 2, '#'], [17, 13, 3, '#'], [23, 14, 10, '#', 4],
    [37, 13, 2, 'h'], [42, 13, 2, '#'], [47, 14, 17, '#', 4], [60, 13, 1, 'B'],
  ]), [12, 2, 'a'], [17, 3, 'b'], [42, 2, 'c']),
  looks: { h: 'horse' },
  loops: [{ block: 'h', dx: 0, dy: -1, secs: 4 }],
  benches: [{ x: 27, y: 13 }, { x: 51, y: 13 }],
  pictures: [{ id: 'nameless', x: 6, y: 13 }],
  opening: { 0: 'back.start' },
  traps: [
    ...turns('b', 'a', 0.2), gives('c', 0.2), strikes('d', 50, 'white.stay'),
    { when: { enter: { x: 23, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'back.left', wait: true }] },
    { when: { enter: { x: 49, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'back.watch', wait: true }] }],
};

const fade = (block: string, phase: number) => ({ block, on: 2, off: 1.7, phase });
export const ana: RoomDef = {
  id: 'ana', chapter: 4, fog: 9,
  hazards: [dark('d', 24, 8, 1.1), loose('n', 57, 14, 2), loose('o', 24, 14, 2)],
  map: trick(build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 6, '#', 4], [8, 14, 3, 'a'], [13, 13, 3, 'b'], [18, 13, 3, 'c'], [24, 14, 8, '#', 4],
    [35, 14, 3, 'd'], [40, 13, 3, 'e'], [45, 12, 3, 'f'], [51, 14, 13, '#', 4], [60, 13, 1, 'B'],
  ]), [51, 2, 'h']),
  blinks: [fade('a', 0), fade('b', 0.7), fade('c', 0.4), fade('d', 0), fade('e', 0.7), fade('f', 0.4)],
  benches: [{ x: 28, y: 13 }],
  signs: [{ id: 'tickets', x: 4.6, y: 11.2, text: 'TICKETS: ASK ANA' }],
  opening: { 0: 'ana.name' },
  traps: [
    ...turns('b', 'c', 0.2), strikes('d', 28.5), gives('h'), strikes('n', 55), strikes('o', 21),
    { when: { enter: { x: 26, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'ana.song', wait: true }] }],
};

export const underSnow: RoomDef = {
  id: 'under-snow', chapter: 4, snow: true, fog: 11,
  hazards: [loose('n', 34, 12, 2), dark('d', 29, 5, 1.2)],
  map: trick(build(64, 18, [
    [2, 12, 1, 'P'], [0, 13, 6, '#', 5], [8, 13, 3, 'a'], [13, 11, 3, 'b'], [18, 12, 2, 'c'], [23, 10, 3, 'd'], [29, 12, 7, '#', 6],
    [39, 12, 3, 'e'], [45, 10, 2, 'f'], [54, 8, 3, 'g'], [59, 10, 5, '#', 8], [61, 9, 1, 'B'],
  ]), [59, 2, 'i']),
  unseen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  winds: [{ x: 49, y: 5, w: 3, h: 13 }],
  benches: [{ x: 31, y: 11 }],
  pictures: [{ id: 'outline', x: 34, y: 11 }],
  opening: { 0: 'snow.start' },
  traps: [
    ...turns('d', 'b'), strikes('d', 30.6), strikes('n', 33.4), gives('g', 0.1), gives('i'),
    { when: { enter: { x: 31, y: 6, w: 5, h: 6 } }, actions: [{ do: 'say', line: 'snow.him', wait: true }] }],
};

// The coat opens when you let go of it, except in the middle, and no drum does the same thing twice.
export const insideOut: RoomDef = {
  id: 'inside-out', chapter: 4, fog: 11, snow: true,
  hazards: [dark('d', 34, 12, 1.3), loose('m', 98, 5, 3)],
  map: trick(build(128, 18, [
    [2, 13, 1, 'P'], [0, 14, 8, '#', 4], [15, 14, 8, '#', 4], [27, 14, 3, '#'], [34, 13, 12, '#', 5], [48, 14, 3, 'a'], [54, 7, 6, '#', 11],
    [68, 11, 3, 'b'], [78, 11, 9, '#', 7], [90, 13, 3, 'c'], [96, 5, 32, '#', 13], [103, 4, 1, 'B'],
  ]), [27, 3, 'n'], [54, 2, 'k'], [85, 2, 's']),
  insideOut: [[0, 40], [82, 128]],
  drums: [
    { block: 'a', skin: 'blank', throws: true, fickle: true }, { block: 'b', skin: 'blank', throws: false, fickle: true }, { block: 'c', skin: 'blank', throws: false, fickle: true, vy: -960 },
  ],
  gust: { dir: -1, on: 1.6, off: 1.6, between: [15, 36] },
  benches: [{ x: 18, y: 13 }, { x: 36, y: 12 }, { x: 56, y: 6 }, { x: 79, y: 10 }],
  opening: { 0: 'inside.start', 1: 'inside.let' },
  traps: [
    gives('n', 0.1), strikes('d', 38), gives('k'), gives('s'), strikes('m', 96),
  ],
};

export const emptyWheel: RoomDef = {
  id: 'empty-wheel', chapter: 4, height: 72, climb: true, fog: 10, snow: true,
  map: build(32, 72, [
    [28, 67, 1, 'P'], [0, 68, 32, '#', 4],
    [20, 66, 5, '#'], [17, 64, 3, '#'], [13, 63, 4, 'm'], [6, 61, 4, '#'], [0, 59, 4, '#'], [7, 57, 3, '#'], [13, 55, 3, '#'], [19, 53, 4, '#'], [26, 51, 6, '#'],
    [20, 49, 3, 'u'], [14, 47, 3, 'v'], [1, 45, 10, '#'], [6, 31, 8, '#'],
    [1, 25, 3, 'a'], [1, 22, 3, 'b'], [1, 19, 3, 'c'], [23, 19, 9, '#'],
    [19, 17, 3, 'p'], [13, 15, 3, 'q'], [5, 13, 6, '#'], [12, 11, 3, '#'], [18, 9, 3, 'r'], [24, 7, 8, '#'], [29, 6, 1, 'B'],
  ]),
  unseen: ['u', 'v'],
  blinks: [fade('p', 0), fade('q', 0.5)],
  looks: { a: 'gondola', b: 'gondola', c: 'gondola' },
  orbits: ['a', 'b', 'c'].map((block, i) => ({ block, x: 18, y: 24, r: 5, secs: 13, phase: i / 3 })),
  winds: [{ x: 1, y: 30, w: 3, h: 15 }],
  opening: { 0: 'climb2.start' },
  traps: [
    ...[...'mr'].map((b) => returns(b)),
    { when: { enter: { x: 1, y: 41, w: 10, h: 4 } }, actions: [{ do: 'say', line: 'climb2.mid', wait: true }] },
    { when: { enter: { x: 24, y: 3, w: 8, h: 4 } }, actions: [{ do: 'say', line: 'climb2.top' }] },
  ],
};

export const lost: RoomDef = {
  id: 'lost', chapter: 4, quiet: true, endless: true, fog: 7, dark: 0.85, insideOut: [[0, 96]],
  map: build(96, 18, [[47, 13, 1, 'P'], [0, 14, 96, '#', 4], [95, 0, 1, 'B']]),
  traps: [
    { when: { after: 5 }, actions: [{ do: 'say', line: 'lost.where' }] },
    { when: { after: 13 }, actions: [{ do: 'say', line: 'lost.stay' }] },
    { when: { after: 34 }, actions: [{ do: 'say', line: 'lost.still' }, { do: 'hint', text: 'Let go' }] },
    { when: { still: 5 }, actions: [{ do: 'finish' }] },
  ],
};
