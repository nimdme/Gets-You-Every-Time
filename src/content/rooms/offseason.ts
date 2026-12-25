import { build } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';

/** The first room again, with most of it gone. Only what is close can be seen. */
export const whatsLeft: RoomDef = {
  id: 'whats-left', chapter: 4, fog: 8,
  map: build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 9, '#', 4], [12, 14, 2, '#'], [17, 13, 3, '#'], [23, 14, 10, '#', 4],
    [37, 13, 2, 'h'], [42, 13, 2, '#'], [47, 14, 17, '#', 4], [60, 13, 1, 'B'],
  ]),
  looks: { h: 'horse' },
  loops: [{ block: 'h', dx: 0, dy: -1, secs: 4 }],
  benches: [{ x: 27, y: 13 }],
  pictures: [{ id: 'nameless', x: 6, y: 13 }],
  opening: { 0: 'back.start' },
  traps: [{ when: { enter: { x: 23, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'back.left', wait: true }] },
    { when: { enter: { x: 49, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'back.watch', wait: true }] }],
};

const fade = (block: string, phase: number) => ({ block, on: 2, off: 1.7, phase });
/** He calls Wren by another name. The floor comes and goes. */
export const ana: RoomDef = {
  id: 'ana', chapter: 4, fog: 9,
  map: build(64, 18, [
    [2, 13, 1, 'P'], [0, 14, 6, '#', 4], [8, 14, 3, 'a'], [13, 13, 3, 'b'], [18, 13, 3, 'c'], [24, 14, 8, '#', 4],
    [35, 14, 3, 'd'], [40, 13, 3, 'e'], [45, 12, 3, 'f'], [51, 14, 13, '#', 4], [60, 13, 1, 'B'],
  ]),
  blinks: [fade('a', 0), fade('b', 0.7), fade('c', 0.4), fade('d', 0), fade('e', 0.7), fade('f', 0.4)],
  benches: [{ x: 28, y: 13 }],
  // The same sign as at the start of Chapter 2.
  signs: [{ id: 'tickets', x: 4.6, y: 11.2, text: 'TICKETS: ASK ANA' }],
  opening: { 0: 'ana.name' },
  traps: [{ when: { enter: { x: 26, y: 7, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'ana.song', wait: true }] }],
};

/** The path cannot be seen, only the snow that has settled on it. */
export const underSnow: RoomDef = {
  id: 'under-snow', chapter: 4, snow: true, fog: 11,
  map: build(64, 18, [
    [2, 12, 1, 'P'], [0, 13, 6, '#', 5], [8, 13, 3, 'a'], [13, 11, 3, 'b'], [18, 12, 2, 'c'], [23, 10, 3, 'd'], [29, 12, 7, '#', 6],
    [39, 12, 3, 'e'], [45, 10, 2, 'f'], [54, 8, 3, 'g'], [59, 10, 5, '#', 8], [61, 9, 1, 'B'],
  ]),
  unseen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  winds: [{ x: 49, y: 5, w: 3, h: 13 }],
  benches: [{ x: 31, y: 11 }],
  pictures: [{ id: 'outline', x: 34, y: 11 }],
  opening: { 0: 'snow.start' },
  traps: [{ when: { enter: { x: 31, y: 6, w: 5, h: 6 } }, actions: [{ do: 'say', line: 'snow.him', wait: true }] }],
};

/** The second big climb, up what is left of the wheel. */
export const emptyWheel: RoomDef = {
  id: 'empty-wheel', chapter: 4, height: 72, climb: true, fog: 10, snow: true,
  map: build(32, 72, [
    [28, 67, 1, 'P'], [0, 68, 32, '#', 4],
    [20, 66, 5, '#'], [17, 64, 3, '#'], [13, 63, 4, '#'], [6, 61, 4, '#'], [0, 59, 4, '#'], [7, 57, 3, '#'], [13, 55, 3, '#'], [19, 53, 4, '#'], [26, 51, 6, '#'],
    [20, 49, 3, 'u'], [14, 47, 3, 'v'], [1, 45, 10, '#'], [6, 31, 8, '#'],
    [1, 25, 3, 'a'], [1, 22, 3, 'b'], [1, 19, 3, 'c'], [23, 19, 9, '#'],
    [19, 17, 3, 'p'], [13, 15, 3, 'q'], [5, 13, 6, '#'], [12, 11, 3, '#'], [18, 9, 3, '#'], [24, 7, 8, '#'], [29, 6, 1, 'B'],
  ]),
  unseen: ['u', 'v'],
  blinks: [fade('p', 0), fade('q', 0.5)],
  looks: { a: 'gondola', b: 'gondola', c: 'gondola' },
  orbits: ['a', 'b', 'c'].map((block, i) => ({ block, x: 18, y: 24, r: 5, secs: 13, phase: i / 3 })),
  winds: [{ x: 1, y: 30, w: 3, h: 15 }],
  opening: { 0: 'climb2.start' },
  traps: [
    { when: { enter: { x: 1, y: 41, w: 10, h: 4 } }, actions: [{ do: 'say', line: 'climb2.mid', wait: true }] },
    { when: { enter: { x: 24, y: 3, w: 8, h: 4 } }, actions: [{ do: 'say', line: 'climb2.top' }] },
  ],
};

/**
 * Lost. The place goes on for ever in both directions, and nothing the player
 * does will get them out. The way through is the promise from Chapter 1:
 * stay where you are.
 */
export const lost: RoomDef = {
  id: 'lost', chapter: 4, quiet: true, endless: true, fog: 7, dark: 0.85,
  map: build(96, 18, [[47, 13, 1, 'P'], [0, 14, 96, '#', 4], [95, 0, 1, 'B']]),
  traps: [
    { when: { after: 5 }, actions: [{ do: 'say', line: 'lost.where' }] },
    { when: { after: 13 }, actions: [{ do: 'say', line: 'lost.stay' }] },
    { when: { after: 34 }, actions: [{ do: 'say', line: 'lost.still' }, { do: 'hint', text: 'Let go' }] },
    { when: { still: 5 }, actions: [{ do: 'finish' }] },
  ],
};
