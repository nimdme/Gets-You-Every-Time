import { screens } from '../../core/room.ts';
import type { RoomDef } from '../../core/types.ts';

/** The first step always catches a new player. Then the carousel. */
export const firstStep: RoomDef = {
  id: 'first-step', chapter: 1, noGlide: true,
  map: screens(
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
  ),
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

/** Teaches waiting, then floating: a shy platform, and a canyon full of organ steam. */
export const shyGap: RoomDef = {
  id: 'shy-gap', chapter: 1,
  map: screens(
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
  ),
  winds: [{ x: 40, y: 7, w: 4, h: 11 }, { x: 52, y: 5, w: 4, h: 13 }],
  benches: [{ x: 28, y: 13 }],
  pictures: [{ id: 'build', x: 31, y: 13 }],
  opening: { 0: 'gap.start' },
  traps: [
    {
      when: { enter: { x: 7.4, y: 0, w: 1, h: 18 } },
      actions: [
        { do: 'send', block: 'm', dx: 8, dy: 0, secs: 0.35 },
        { do: 'say', line: 'gap.back', delay: 1.9 },
      ],
    },
    // Waiting on the first ledge always calls the ferry back, however often it is missed.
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
      actions: [{ do: 'say', line: 'coat', wait: true }, { do: 'hint', text: 'Hold jump in the air to float' }],
    },
  ],
};

/** The balloon leads you to the top of the wheel, then waits where you began. The way back is a long float down. */
export const runaway: RoomDef = {
  id: 'runaway', chapter: 1, height: 36,
  map: [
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
  ],
  looks: { u: 'gondola', v: 'gondola' },
  loops: [
    { block: 'u', dx: 2, dy: -3, secs: 4.4 },
    { block: 'v', dx: 1, dy: -2.5, secs: 4.4, phase: 0.5 },
  ],
  pictures: [{ id: 'wheel', x: 26, y: 5 }],
  winds: [{ x: 2, y: 11, w: 4, h: 14 }],
  opening: { 0: 'balloon.start' },
  traps: [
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

/** The easy way cannot be finished, until enough falls have lit it. The hard way is nearly honest. */
export const easyWay: RoomDef = {
  id: 'easy-way', chapter: 1,
  map: screens(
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
  ),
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
    { when: { enter: { x: 29, y: 12, w: 4, h: 6 } }, actions: [{ do: 'drop', block: 'a' }] },
    { when: { enter: { x: 27, y: 4, w: 2, h: 4 } }, actions: [{ do: 'say', line: 'sign.hard' }] },
    { when: { landOn: 'e' }, actions: [{ do: 'drop', block: 'e', delay: 0.35 }] },
    { when: { after: 0 }, attempts: { min: 3 }, actions: [{ do: 'sign', sign: 'low', text: 'EASY(?) WAY ↓' }] },
  ],
};

/** Every trick again, then a glove that throws you exactly where you need to go. */
export const everyTrick: RoomDef = {
  id: 'every-trick', chapter: 1,
  map: screens(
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
  ),
  springs: ['k'],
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
    { when: { landOn: 'a' }, actions: [{ do: 'drop', block: 'a', delay: 0.08 }] },
    {
      when: { enter: { x: 10.2, y: 9, w: 1, h: 9 } },
      actions: [
        { do: 'move', block: 'm', dx: 3, dy: 0, secs: 0.22 },
        { do: 'move', block: 'm', dx: -3, dy: 0, secs: 0.6, delay: 1.1 },
      ],
    },
    { when: { landOn: 'k' }, repeat: 0.3, actions: [{ do: 'spring', block: 'k', vy: -860, delay: 0.12 }] },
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
