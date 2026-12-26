import { build } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';
import { firstStep, stepMap } from './funhouse.ts';

export const gotYou: RoomDef = {
  ...firstStep, map: stepMap, hazards: [], id: 'got-you', chapter: 5, companion: true, noGlide: false, benches: [], pictures: [{ id: 'poster', x: 6, y: 13 }],
  opening: { 0: 'home.jump' },
  traps: [
    { when: { enter: { x: 12, y: 0, w: 3, h: 18 } }, actions: [{ do: 'drop', block: 'b' }, { do: 'drop', block: 'c' }] },
    { when: { enter: { x: 33, y: 8, w: 2, h: 6 } }, actions: [{ do: 'say', line: 'home.horses', wait: true }] },
  ],
};

// It starts with the coat inside out, and Wren puts it right.
export const goodWords: RoomDef = {
  id: 'good-words', chapter: 5, companion: true,
  map: build(96, 18, [
    [2, 13, 1, 'P'], [0, 14, 14, '#', 4], [16, 14, 3, 'g'], [21, 8, 5, '#'], [29, 14, 7, 'a'], [39, 13, 5, 'b'], [47, 12, 8, 'c'], [62, 9, 8, 'd'], [73, 11, 23, '#', 7], [80, 10, 1, 'B'],
  ]),
  insideOut: [[0, 7]],
  drums: [{ block: 'g', skin: 'blank', throws: true, label: 'BOING' }],
  words: { a: 'THE ADMIRAL', b: 'TOAST', c: 'ONE COAT', d: 'BUDGE UP' },
  winds: [{ x: 57, y: 6, w: 3, h: 12 }],
  pictures: [{ id: 'new', x: 76, y: 10 }],
  opening: { 0: 'home.coat' },
  traps: [
    { when: { enter: { x: 9, y: 0, w: 5, h: 14 } }, actions: [{ do: 'say', line: 'home.drum', wait: true }] },
    { when: { enter: { x: 21, y: 0, w: 5, h: 8 } }, actions: [{ do: 'say', line: 'home.words', wait: true }] },
    { when: { enter: { x: 73, y: 5, w: 5, h: 6 } }, actions: [{ do: 'say', line: 'home.new', wait: true }] },
  ],
};

export const whoIsThat: RoomDef = {
  id: 'who-is-that', chapter: 5, companion: true, water: 14, height: 23,
  map: build(64, 23, [
    [2, 11, 1, 'P'], [0, 12, 7, '#', 11], [9, 12, 3, 'a'], [14, 11, 3, 'b'], [19, 12, 3, 'c'], [24, 13, 15, 'j'],
    [41, 12, 3, 's'], [51, 12, 13, '#', 11], [60, 11, 1, 'B'],
  ]),
  looks: { s: 'boat' },
  loops: [{ block: 's', dx: 6, dy: 0, secs: 6, arc: 0.7 }],
  stillWater: [26, 38],
  opening: { 0: 'home.water' },
  traps: [],
};

export const oneMoreRide: RoomDef = {
  id: 'one-more-ride', chapter: 5, companion: true, height: 36,
  map: build(32, 36, [
    [3, 31, 1, 'P'], [0, 32, 32, '#', 4], [1, 28, 4, 'a'], [1, 24, 4, 'b'], [1, 20, 4, 'c'], [1, 16, 4, 'd'], [22, 11, 10, '#'], [28, 10, 1, 'B'],
  ]),
  looks: { a: 'gondola', b: 'gondola', c: 'gondola', d: 'gondola' },
  orbits: ['a', 'b', 'c', 'd'].map((block, i) => ({ block, x: 16, y: 20.5, r: 9, secs: 20, phase: 0.3 + i / 4 })),
  opening: { 0: 'home.heights' },
  traps: [{ when: { enter: { x: 22, y: 6, w: 6, h: 5 } }, actions: [{ do: 'say', line: 'home.view' }] }],
};

export const lastStep: RoomDef = {
  id: 'last-step', chapter: 5, companion: true, noGlide: true,
  map: build(32, 18, [[2, 13, 1, 'P'], [0, 14, 13, '#', 4], [13, 14, 6, 'a', 4], [19, 14, 13, '#', 4], [29, 13, 1, 'B']]),
  opening: { 0: 'last.step' },
  traps: [{ when: { landOn: 'a' }, actions: [{ do: 'stay', block: 'a' }, { do: 'move', block: 'a', dx: 0, dy: 0.34, secs: 0.12, delay: 0.25 }, { do: 'finish', delay: 0.5 }] }],
};
