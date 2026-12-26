import { build, screens } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';
import { gives, goes, loose, mallet, nails, returns, strikes, trick } from './tricks.ts';

export const stepMap = screens(
  [
    '..P.............................',
    '##########aaabbbcccddd##########',
    '##########aaabbbcccddd##########',
    '##########aaabbbcccddd##########',
    '##########aaabbbcccddd##########',
  ],
  [
    '......ff..gg..hh............B...',
    '####..............##############',
    '####..............##############',
    '####..............##############',
    '####..............##############',
  ],
);
export const firstStep: RoomDef = {
  id: 'first-step', chapter: 1, noGlide: true,
  hazards: [mallet('m', 57, 8.6)],
  map: trick(stepMap, [50, 2, 'k']),
  looks: { f: 'horse', g: 'horse', h: 'horse' },
  loops: [
    { block: 'f', dx: 0, dy: -1.6, secs: 2.6 },
    { block: 'g', dx: 0, dy: -1.6, secs: 2.6, phase: 0.33 },
    { block: 'h', dx: 0, dy: -1.6, secs: 2.6, phase: 0.66 },
  ],
  benches: [{ x: 27, y: 13 }],
  pictures: [{ id: 'poster', x: 6, y: 13 }],
  opening: { 0: 'step.start', 1: 'step.fall', 2: 'light.first' },
  traps: [
    gives('k'), strikes('m', 50, 'meet.mallet'),
    {
      when: { enter: { x: 14, y: 0, w: 2, h: 18 } }, attempts: { max: 0 },
      actions: [{ do: 'drop', block: 'a' }, { do: 'drop', block: 'b' }, { do: 'drop', block: 'c' }, { do: 'drop', block: 'd' }],
    },
    { when: { landOn: 'b' }, attempts: { min: 1 }, actions: [{ do: 'drop', block: 'b', delay: 0.08 }] },
    { when: { landOn: 'c' }, attempts: { min: 1 }, actions: [{ do: 'drop', block: 'c', delay: 0.28 }, { do: 'say', line: 'step.after' }] },
    { when: { enter: { x: 24, y: 8, w: 1, h: 6 } }, actions: [{ do: 'say', line: 'step.floor' }] },
    { when: { enter: { x: 33, y: 8, w: 2, h: 6 } }, actions: [{ do: 'say', line: 'horses' }] },
  ],
};

export const shyGap: RoomDef = {
  id: 'shy-gap', chapter: 1,
  hazards: [loose('n', 34, 14, 2), loose('o', 59, 11, 2)],
  map: trick(screens(
    [
      '..P.............................',
      '########...mmmmm..........######',
      '########...mmmmm..........######',
      '########...mmmmm..........######',
      '########...mmmmm..........######',
    ],
    [
      '................................',
      '..............................B.',
      '...........................#####',
      '..............###..........#####',
      '...........................#####',
      '#####......................#####',
      '#####......................#####',
      '#####......................#####',
      '#####......................#####',
    ],
  ), [46, 3, 'n']),
  winds: [{ x: 40, y: 7, w: 4, h: 11 }, { x: 52, y: 5, w: 4, h: 13 }],
  benches: [{ x: 28, y: 13 }],
  pictures: [{ id: 'build', x: 31, y: 13 }],
  opening: { 0: 'gap.start' },
  traps: [
    strikes('n', 32.4, 'meet.nails'), gives('n', 0.25), strikes('o', 56),
    {
      when: { enter: { x: 7.4, y: 0, w: 1, h: 18 } },
      actions: [
        { do: 'send', block: 'm', dx: 8, dy: 0, secs: 0.35 },
        { do: 'say', line: 'gap.back', delay: 1.9 },
      ],
    },
    // bring the ferry back, or anyone who misses it is stuck
    { when: { enter: { x: 0, y: 0, w: 8, h: 18 } }, away: 'm', repeat: 2, actions: [{ do: 'send', block: 'm', dx: 0, dy: 0, secs: 0.8, delay: 1 }] },
    {
      when: { landOn: 'm' }, repeat: 2,
      actions: [{ do: 'say', line: 'gap.kind' }, { do: 'send', block: 'm', dx: 8, dy: 0, secs: 2.2, delay: 0.9 }],
    },
    {
      when: { enter: { x: 28, y: 9, w: 3, h: 5 } },
      actions: [{ do: 'say', line: 'draw.build', wait: true }],
    },
    {
      when: { enter: { x: 33, y: 6, w: 2, h: 8 } },
      actions: [{ do: 'say', line: 'coat', wait: true }, { do: 'teach' }],
    },
  ],
};

export const runaway: RoomDef = {
  id: 'runaway', chapter: 1, height: 36,
  hazards: [loose('n', 13, 32, 3)],
  map: trick([
    '................................',
    '.........................#######',
    '................................',
    '................................',
    '................................',
    '....................vvv.........',
    '................................',
    '................................',
    '................................',
    '.......#####..uuu...............',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '......#bbb######................',
    '..####..........................',
    '..................####..........',
    '................................',
    '.......................###......',
    '................................',
    '...................###..........',
    '....P........................B..',
    '#########################aaaa###',
    '#########################aaaa###',
    '#########################aaaa###',
    '#########################aaaa###',
  ], [7, 3, 'k', 27], [7, 5, 'd', 9]),
  looks: { u: 'gondola', v: 'gondola' },
  loops: [
    { block: 'u', dx: 2, dy: -3, secs: 4.4 },
    { block: 'v', dx: 1, dy: -2.5, secs: 4.4, phase: 0.5 },
  ],
  pictures: [{ id: 'wheel', x: 26, y: 5 }],
  winds: [{ x: 2, y: 11, w: 4, h: 14 }],
  opening: { 0: 'balloon.start' },
  traps: [
    goes('k', 5.6), strikes('n', 11.6), returns('d', 0.4),
    {
      when: { enter: { x: 24.5, y: 28.5, w: 7.5, h: 4 } },
      actions: [
        { do: 'balloon', x: 29, y: 5, secs: 1.3 },
        { do: 'say', line: 'balloon.near' },
        { do: 'drop', block: 'a', delay: 0.3 },
      ],
    },
    { when: { landOn: 'b' }, actions: [{ do: 'drop', block: 'b', delay: 0.25 }] },
    {
      when: { enter: { x: 25, y: 2, w: 7, h: 4 } },
      actions: [
        { do: 'balloon', x: 1, y: 31, secs: 2.2 },
        { do: 'say', line: 'wheel.top' },
        { do: 'say', line: 'wheel.down', delay: 7 },
      ],
    },
  ],
};

export const easyWay: RoomDef = {
  id: 'easy-way', chapter: 1,
  hazards: [mallet('m', 55, 5.6)],
  map: trick(screens(
    [
      '.................sss.......##...',
      '............##..................',
      '..P.....##......................',
      '#######.........................',
      '#######.........................',
      '########........................',
      '########################aaaaaaaa',
      '########################aaaaaaaa',
      '########################aaaaaaaa',
      '########################aaaaaaaa',
    ],
    [
      'ttt.............................',
      '...........ee...................',
      '............................B...',
      '..................##############',
      '..................##############',
      '................################',
      'aaaaaaaaaaaaaaaa################',
      'aaaaaaaaaaaaaaaa################',
      'aaaaaaaaaaaaaaaa################',
      'aaaaaaaaaaaaaaaa################',
    ],
  ), [12, 2, 'p'], [56, 6, 'n']),
  looks: { s: 'boat', t: 'boat' },
  loops: [
    { block: 's', dx: 6, dy: 0, secs: 3.6, arc: 1.4 },
    { block: 't', dx: 6, dy: 0, secs: 3.6, arc: 1.4, phase: 0.5 },
  ],
  signs: [
    { id: 'low', x: 5.2, y: 9.7, text: 'EASY WAY ↓' },
    { id: 'high', x: 5.2, y: 8.5, text: 'HARD WAY ↑' },
  ],
  opening: { 0: 'sign.start', 1: 'sign.fall' },
  traps: [
    gives('p', 0.1), strikes('m', 48), gives('n'),
    { when: { enter: { x: 29, y: 12, w: 4, h: 6 } }, actions: [{ do: 'drop', block: 'a' }] },
    { when: { enter: { x: 27, y: 4, w: 2, h: 4 } }, actions: [{ do: 'say', line: 'sign.hard' }] },
    { when: { landOn: 'e' }, actions: [{ do: 'drop', block: 'e', delay: 0.35 }] },
    { when: { after: 0 }, attempts: { min: 3 }, actions: [{ do: 'sign', sign: 'low', text: 'EASY(?) WAY ↓' }] },
  ],
};

// Stripes throw you, stars hold you. Learn it well.
export const drums: RoomDef = {
  id: 'drums', chapter: 1,
  hazards: [nails('a', 20, 8, 1), loose('n', 26, 8, 3), mallet('m', 70.5, 1.6)],
  map: trick(build(96, 18, [
    [2, 13, 1, 'P'], [0, 14, 20, '#', 4], [6, 13, 3, 'a'], [11, 13, 3, 'b'], [16, 13, 3, 'c'], [20, 8, 9, '#', 10],
    [36, 12, 3, 'd'], [45, 12, 3, 'e'], [56, 14, 3, 'f'], [62, 7, 34, '#', 11], [73, 6, 1, 'B'],
  ]), [62, 3, 'm']),
  drums: [
    { block: 'a', skin: 'stripes', throws: true, vy: -720 }, { block: 'b', skin: 'stars', throws: false }, { block: 'c', skin: 'stripes', throws: true },
    { block: 'd', skin: 'stars', throws: false }, { block: 'e', skin: 'stars', throws: false }, { block: 'f', skin: 'stripes', throws: true },
  ],
  benches: [{ x: 23, y: 7 }],
  opening: { 0: 'drum.start' },
  traps: [
    strikes('n', 24.4), gives('m'), strikes('m', 63.4),
  ],
};

export const everyTrick: RoomDef = {
  id: 'every-trick', chapter: 1,
  hazards: [loose('n', 32, 8, 3), mallet('m', 93, 2.4)],
  map: trick(screens(
    [
      '..........................######',
      '................................',
      '................................',
      '................................',
      '................................',
      '..P.............................',
      '#####aaa###...mmmm...kkk........',
      '#####aaa###...mmmm...kkk........',
      '#####aaa###...mmmm...kkk........',
      '#####aaa###...mmmm...kkk........',
    ],
    [
      '...................#####........',
      '###...ff..gg....................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
    ],
    [
      '............................B...',
      '..########..............########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
      '........................########',
    ],
  ), [51, 5, 'n']),
  drums: [{ block: 'k', skin: 'stripes', throws: true, vy: -860 }],
  hidden: ['glove'],
  looks: { f: 'horse', g: 'horse' },
  loops: [
    { block: 'f', dx: 0, dy: -1.6, secs: 2.6 },
    { block: 'g', dx: 0, dy: -1.6, secs: 2.6, phase: 0.4 },
  ],
  winds: [{ x: 45, y: 3, w: 4, h: 15 }, { x: 58, y: 4, w: 4, h: 14 }],
  benches: [{ x: 29, y: 7 }, { x: 67, y: 7 }],
  props: [{ id: 'glove', look: 'glove', x: 65.4, y: 6.8, w: 3, h: 1.1, flip: true }],
  opening: { 0: 'all.start' },
  traps: [
    strikes('n', 30.6), gives('n', 0.1), strikes('m', 86),
    { when: { landOn: 'a' }, actions: [{ do: 'drop', block: 'a', delay: 0.08 }] },
    {
      when: { enter: { x: 10.2, y: 9, w: 1, h: 9 } },
      actions: [
        { do: 'move', block: 'm', dx: 3, dy: 0, secs: 0.22 },
        { do: 'move', block: 'm', dx: -3, dy: 0, secs: 0.6, delay: 1.1 },
      ],
    },
    { when: { enter: { x: 28, y: 4, w: 2, h: 4 } }, actions: [{ do: 'say', line: 'bench' }] },
    { when: { enter: { x: 32, y: 2, w: 4, h: 6 } }, actions: [{ do: 'say', line: 'rain', wait: true }] },
    {
      when: { enter: { x: 71, y: 3, w: 3, h: 5 } }, repeat: 3,
      actions: [
        { do: 'show', block: 'glove' },
        { do: 'move', block: 'glove', dx: 3.4, dy: 0, secs: 0.1 },
        { do: 'shove', vx: 620, vy: -720, lock: 0.95 },
        { do: 'say', line: 'all.glove' },
        { do: 'move', block: 'glove', dx: -3.4, dy: 0, secs: 0.8, delay: 0.5 },
        { do: 'hide', block: 'glove', delay: 1.4 },
      ],
    },
  ],
};
