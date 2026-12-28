import { build, screens } from '../../core/room.ts';
import type { Hazard, RoomDef, Skin } from '../../core/types.ts';
import { dark, either, gives, loose, mallet, nails, roller, strikes, trick, turns, warns } from './tricks.ts';

export const again: RoomDef = {
  id: 'again', chapter: 2,
  hazards: [loose('n', 56, 14, 2), mallet('m', 36, 8.6)],
  map: trick(screens(
    [
      '..P.............................',
      '######################ccccc#####',
      '######################ccccc#####',
      '######################ccccc#####',
      '######################ccccc#####',
    ],
    [
      '............#########...........',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '.............................B..',
      '#######kkk..............########',
      '#######kkk..............########',
      '#######kkk..............########',
      '#######kkk..............########',
    ],
  ), [18, 4, 'd']),
  drums: [{ block: 'k', skin: 'stripes', throws: true, vy: -940, bell: true }],
  benches: [{ x: 29, y: 13 }],
  signs: [{ id: 'tickets', x: 5.4, y: 11.2, text: 'TICKETS: ASK ANA' }, { id: 'whale', x: 34.5, y: 11.2, text: 'FERRIS WHALE →' }],
  traps: [
    ...turns('c', 'd', 0.25), strikes('m', 29), strikes('n', 53),
    { when: { enter: { x: 14, y: 6, w: 3, h: 8 } }, attempts: { max: 0 }, actions: [{ do: 'say', line: 'mid.again', wait: true }] },
    { when: { enter: { x: 34, y: 6, w: 2, h: 8 } }, actions: [{ do: 'say', line: 'mid.whale' }] },
    { when: { enter: { x: 44, y: 2, w: 8, h: 4 } }, actions: [{ do: 'say', line: 'mid.bell', wait: true }] },
  ],
};

export const ducks: RoomDef = {
  id: 'ducks', chapter: 2, water: 14.2, pool: true,
  hazards: [...[0, 0.5].map((phase, i): Hazard => ({ id: `cork${i}`, look: 'ball', x: 27, y: 8.3 + i * 1.6, w: 0.7, h: 0.7, dx: -22, dy: 2, secs: 3, every: 4, phase })), loose('n', 34, 14, 2)],
  map: trick(screens(
    [
      '..P.............................',
      '......aa...bb...cc...dd.........',
      '######......................####',
      '######......................####',
      '######......................####',
      '######......................####',
    ],
    [
      '...........................B....',
      '........................########',
      '................................',
      '......ee...ff...gg...hh.........',
      '####............................',
      '####............................',
      '####............................',
      '####............................',
    ],
  ), [56, 3, 'k']),
  looks: Object.fromEntries([...'abcdefgh'].map((d) => [d, 'duck'])),
  belts: [
    { blocks: ['a', 'b', 'c', 'd'], from: 6, to: 26, speed: 2.4 },
    { blocks: ['e', 'f', 'g', 'h'], from: 36, to: 56, speed: -2.4 },
  ],
  benches: [{ x: 29, y: 13 }],
  pictures: [{ id: 'fish', x: 32, y: 13 }],
  signs: [{ id: 'prize', x: 4.4, y: 11.2, text: 'WIN A PRICE' }],
  opening: { 0: 'duck.start' },
  traps: [
    ...turns('c', 'b', 0.25), strikes('n', 32.6), warns('meet.corks', 6), gives('k'),
    { when: { enter: { x: 29, y: 8, w: 5, h: 6 } }, actions: [{ do: 'say', line: 'duck.fish', wait: true }] },
    { when: { landOn: 'g' }, actions: [{ do: 'drop', block: 'g', delay: 0.2 }] },
  ],
};

export const lake: RoomDef = {
  id: 'lake', chapter: 2, water: 14,
  hazards: [loose('n', 30, 12, 2), loose('o', 58, 12, 2)],
  map: (screens(
    [
      '....................dd..........',
      '..P..........bb.................',
      '######..aaa.....vv........######',
      '######.....................#####',
      '######.....................#####',
      '######.....................#####',
      '######.....................#####',
      '######.....................#####',
    ],
    [
      '................................',
      '............ff...............B..',
      '......eee.......ww..ggg...######',
      '..........................######',
      '..........................######',
      '..........................######',
      '..........................######',
      '..........................######',
    ],
  )),
  unseen: ['a', 'b', 'd', 'e', 'f', 'g'],
  unreal: ['v', 'w'],
  benches: [{ x: 28, y: 11 }],
  opening: { 0: 'lake.start' },
  traps: [
    ...turns('b', 'd'), gives('e', 0.1), strikes('n', 28.6), strikes('o', 55),
    { when: { enter: { x: 26, y: 5, w: 4, h: 7 } }, actions: [{ do: 'say', line: 'lake.mirror', wait: true }] },
  ],
};

const flicker = (block: string, phase: number) => ({ block, on: 1.9, off: 1.3, phase });
export const oldBulbs: RoomDef = {
  id: 'old-bulbs', chapter: 2, dark: 0.6,
  hazards: [dark('d', 26, 9, 1.1), mallet('m', 63, 7.6)],
  map: trick(screens(
    [
      '..................ccc...........',
      '..P..........bbb.......ddd......',
      '######..aaa.................####',
      '######......................####',
      '######......................####',
      '######......................####',
      '######......................####',
    ],
    [
      '...........fff..................',
      '......eee.............hhh....B..',
      '##..............ggg.......######',
      '##........................######',
      '##........................######',
      '##........................######',
      '##........................######',
    ],
  ), [5, 1, 'm']),
  blinks: [flicker('a', 0), flicker('b', 0.75), flicker('c', 0.5), flicker('d', 0.25), flicker('e', 0), flicker('f', 0.75), flicker('g', 0.5), flicker('h', 0.25)],
  benches: [{ x: 29, y: 12 }],
  pictures: [{ id: 'hat', x: 31, y: 12 }],
  opening: { 0: 'dim.start', 1: 'dim.light' },
  traps: [
    gives('m'), ...turns('d', 'c', 0.2), strikes('d', 28.6, 'meet.dark'), strikes('m', 54),
    { when: { enter: { x: 29, y: 6, w: 5, h: 7 } }, actions: [{ do: 'say', line: 'dim.hat', wait: true }] },
  ],
};

// Every gap has a drum that helps and one that doesn't, and there is less and less time to think about which is which.
// Under a board, anything that throws is the wrong one. In front of a wall, it is the only one.
// Whoever gets through this knows the rule by heart, and then the next room turns it round.
const STRIPES = 'adehiknq', STARS = 'bcfgjlmop';
export const byHeart: RoomDef = {
  id: 'by-heart', chapter: 2,
  map: build(192, 18, [
    [2, 13, 1, 'P'], [0, 14, 9, '#', 4], [10, 13, 3, 'a'], [14, 13, 3, 'b'], [20, 14, 8, '#', 4],
    [29, 14, 3, 'c'], [33, 14, 3, 'd'], [38, 7, 9, '#', 11], [50, 10, 3, 'e'], [56, 10, 3, 'f'], [62, 9, 10, '#', 9],
    [73, 11, 3, 'g'], [77, 11, 3, 'h'], [84, 6, 7, '#', 12], [93, 9, 3, 'i'], [98, 9, 3, 'j'], [104, 8, 10, '#', 10],
    [115, 10, 3, 'k'], [119, 10, 3, 'l'], [124, 5, 9, '#', 13], [134, 8, 3, 'm'], [139, 8, 3, 'n'], [144, 8, 3, 'o'], [150, 7, 8, '#', 11],
    [159, 9, 3, 'p'], [163, 9, 3, 'q'], [168, 3, 8, '#', 15], [180, 8, 12, '#', 10], [188, 7, 1, 'B'],
  ]),
  drums: [...[...STRIPES].map((block) => ({ block, skin: 'stripes' as const, throws: true, quick: true })), ...[...STARS].map((block) => ({ block, skin: 'stars' as const, throws: false, quick: true }))],
  hazards: [
    nails('one', 9, 8, 11, true), nails('two', 50, 0, 11, true), nails('three', 87, 0, 18, true), nails('four', 136, 0, 9, true),
    roller('first', 63, 122, 3.5), roller('second', 125, 184, 3.9),
  ],
  benches: [{ x: 23, y: 13 }, { x: 41, y: 6 }, { x: 65, y: 8 }, { x: 128, y: 4 }],
  opening: { 0: 'heart.start' },
  traps: [
    // the first half teaches the rule. After that there is only one choice, with the clock behind him
    ...either('i', 'j'), ...either('k', 'l'), ...either('n', 'o'), ...either('p', 'q'),
    { when: { enter: { x: 84, y: 0, w: 5, h: 6 } }, actions: [{ do: 'say', line: 'heart.pick', wait: true }] },
    // it always comes, or Wren would be shouting about nothing. It has to be in sight when they do
    { ...strikes('first', 69, 'heart.run'), trick: false }, { ...strikes('second', 131), trick: false },
  ],
};

// The same drums, and then it was always the other way round. Nobody sees them change: the ones ahead already have, the ones behind do it
// once they are out of sight. The first surprise is on solid floor, the next over a gap.
const over = (skin: Skin) => (block: string) => ({ do: 'turn' as const, block, skin });
const drum = (skin: Skin, throws: boolean) => (block: string) => ({ block, skin, throws, ...(block === 'd' ? { vy: -760 } : {}), ...('fij'.includes(block) ? { quick: true } : {}) });
export const wrongDrums: RoomDef = {
  id: 'wrong-drums', chapter: 2,
  hazards: [loose('n', 49, 13, 2), loose('o', 66, 13, 3), mallet('m', 121.4, 1.6), nails('b', 86, 1, 20, true)],
  map: trick(build(128, 18, [
    [2, 13, 1, 'P'], [0, 14, 8, '#', 4], [10, 15, 3, 'a'], [16, 8, 7, '#', 10], [31, 11, 3, 'b'], [40, 13, 3, 'c'], [48, 13, 21, '#', 5],
    [56, 12, 3, 'd'], [63, 12, 3, 'e'], [73, 14, 3, 'f'], [78, 14, 3, 'g'], [82, 7, 8, '#', 11], [94, 11, 3, 'j'], [99, 11, 3, 'h'], [107, 11, 3, 'i'], [112, 11, 3, 'k'], [116, 7, 12, '#', 11], [122, 6, 1, 'B'],
  ]), [21, 2, 'q'], [82, 2, 'p']),
  drums: [
    ...[...'a'].map(drum('stripes', true)), ...[...'bc'].map(drum('stars', false)),
    ...[...'dfij'].map(drum('stars', true)), ...[...'eghk'].map(drum('stripes', false)),
  ],
  benches: [{ x: 51, y: 12 }, { x: 86, y: 6 }],
  traps: [
    // the same choice as in the room before, where the answer was the other one
    ...either('f', 'g'), ...either('j', 'h'), ...either('i', 'k'),
    gives('q'), gives('p'), strikes('n', 46), strikes('o', 64.4), strikes('m', 114.3),
    // all the way to the end, so starting again from a bench changes nothing
    { when: { enter: { x: 66, y: 0, w: 62, h: 18 } }, actions: [over('stars')('a'), ...[...'bc'].map(over('stripes'))] },
    { when: { enter: { x: 60, y: 0, w: 8, h: 13 } }, actions: [{ do: 'say', line: 'drum.wrong', wait: true }] },
  ],
};

export const wrongBalloons: RoomDef = {
  id: 'wrong-balloons', chapter: 2, height: 36,
  hazards: [nails('n', 13, 32, 19)],
  map: trick([
    '.............................B..',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '..........................######',
    '..........#####.................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '.....kkk####....................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '.......................######...',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '........####....................',
    '...P............................',
    '################################',
    '################################',
    '################################',
    '################################',
  ], [23, 3, 'e']),
  drums: [{ block: 'k', skin: 'stars', throws: true, vy: -960, bell: true }],
  decoys: [
    { x: 14, y: 27 }, { x: 17, y: 25 }, { x: 20, y: 23 },
    { x: 20, y: 20 }, { x: 17, y: 18 }, { x: 14, y: 16 },
    { x: 17, y: 6 }, { x: 20, y: 6 }, { x: 23, y: 6 }, { x: 29, y: 5 },
  ],
  opening: { 0: 'ball.start' },
  benches: [{ x: 28, y: 22 }, { x: 10, y: 15 }],
  traps: [
    gives('e'),
    { when: { enter: { x: 23, y: 18, w: 6, h: 5 } }, actions: [{ do: 'say', line: 'ball.slippers', wait: true }] },
    { when: { after: 0 }, actions: [{ do: 'balloon', x: 29, y: -9, secs: 0 }] },
    {
      when: { enter: { x: 27, y: 2, w: 5, h: 5 } },
      actions: [{ do: 'say', line: 'ball.finds' }, { do: 'balloon', x: 30, y: 6, secs: 3, delay: 1.2 }],
    },
  ],
};
