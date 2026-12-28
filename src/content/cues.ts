// When things happen in the last scene and the credits, in seconds.
// The films and the music (scripts/compose.ts) both read this. If you change a number, render the music again.

// The last scene. It waits at WAIT until the player reaches out.
const START = 15.5, ASK = START + 32, WAIT = ASK + 4, COUNT = WAIT + 47, MORNING = COUNT + 17;
export const LAST = {
  // the room fades in, and the music with it
  ROOM: 9.5,
  START, ASK, WAIT,
  // one breath after they touch. The music before it goes on until then, so it never stops
  TRUTH: WAIT + 1.3,
  EVERY: WAIT + 16,
  HIS: WAIT + 21, WRENS: WAIT + 33.6,
  COUNT, MORNING,
  // three mornings with the same words, and all the visits in between
  DAYS: [MORNING, MORNING + 9.8, MORNING + 24.8] as const,
  STORY: MORNING + 49.9,
  // the tune comes home as he goes into the light, and rings out before the credits
  HOME: MORNING + 63.5,
  END: MORNING + 70.4,
};
// The still water: the reflection changes, the picture turns over, Wren says who is who, and it turns back
export const WATER = { CHANGE: 3.8, TURN: 6.5, TALL: 9.1, BACK: 13.2, END: 16.8 };
// from the start of a morning until Wren speaks
export const HELLO = 2.6;

// Wren comes back all year round. Every visit fades into the next one, like two pictures on the same piece of film.
// Only two at a time: a fade must be over before the next one starts.
export type Sky = 'sun' | 'leaves' | 'snow' | 'rain';
// dusk: 1 is night, a little is a grey morning. touch: they hold hands. up: he looks at Wren. clock: hour and minute, never the same twice.
// date: month and day on the flip calendar. It only ever goes forward, and it has to suit the sky
export interface Visit { at: number; sky: Sky; fade: number; dusk?: number; touch?: number; up?: number; smile?: boolean; clock: [number, number]; date: [month: number, day: number]; says?: boolean }
// the day of the long talk. The first morning is the one after it
export const TALK_DAY: [month: number, day: number] = [6, 11];
const [FIRST, SECOND, THIRD] = LAST.DAYS;
export const VISITS: Visit[] = [
  { at: FIRST, sky: 'sun', fade: 0, clock: [9, 50], date: [6, 12], says: true },
  { at: FIRST + 6.6, sky: 'leaves', fade: 3, clock: [10, 20], date: [10, 21], dusk: 0.15, touch: 1, up: 1, smile: true },
  { at: SECOND, sky: 'snow', fade: 2.8, clock: [10, 5], date: [1, 14], says: true },
  { at: SECOND + 6, sky: 'rain', fade: 2.4, clock: [9, 35], date: [3, 27], dusk: 0.35 },
  { at: SECOND + 8.4, sky: 'sun', fade: 2.2, clock: [10, 40], date: [7, 8], up: 1, smile: true },
  { at: SECOND + 10.6, sky: 'leaves', fade: 2.1, clock: [10, 10], date: [11, 3], dusk: 0.35, touch: 1 },
  { at: SECOND + 12.7, sky: 'snow', fade: 2.3, clock: [9, 25], date: [2, 19], dusk: 0.15, touch: 1, up: 1, smile: true },
  { at: THIRD, sky: 'rain', fade: 3, clock: [10, 30], date: [4, 16], says: true },
];

export type Act = 'title' | 'floor' | 'ducks' | 'admiral' | 'glove' | 'bell' | 'wheel' | 'music' | 'plain';
export interface Stop { act: Act; head: string; sub?: string; room?: number }
export const STOPS: Stop[] = [
  { act: 'title', head: 'Gets You Every Time', room: 760 },
  { act: 'floor', head: 'The Floor', sub: 'did its best' },
  { act: 'ducks', head: 'The Ducks', sub: 'two of them can say quack' },
  { act: 'admiral', head: 'The Admiral', sub: 'worked for toast' },
  { act: 'glove', head: 'The Glove', sub: 'would like to say sorry' },
  { act: 'bell', head: 'The Bell', sub: 'there was a magnet in his shoe' },
  { act: 'wheel', head: 'The Big Wheel', sub: 'also known as the moon' },
  { act: 'music', head: 'The Waltz', sub: 'Mum still sings it. Badly.' },
  { act: 'plain', head: 'And you', sub: 'If you have a Tomas of your own, you are not alone.\nA dementia charity near you can help.', room: 720 },
  { act: 'plain', head: 'Tomas', sub: 'who never stopped looking' },
  { act: 'plain', head: 'Wren', sub: 'who kept coming back' },
];

// px per second, and how far ahead of him a name opens
export const SPEED = 84, AHEAD = 470;
// Seconds after the first step. AGAIN and later count from where they stop, behind the tent.
export const PARADE = (() => {
  const DAWN = 18;
  let x = DAWN * SPEED + 420;
  const stops = STOPS.map(({ room = 600 }) => { x += room; return x - room / 2; });
  const tent = x + 330, end = tent + 520, halt = end / SPEED;
  const opens = (head: string) => (stops[STOPS.findIndex((s) => s.head === head)]! - AHEAD) / SPEED;
  return {
    DAWN, stops, tent, end,
    YOU: opens('And you'), TOMAS: opens('Tomas'), WREN: opens('Wren'),
    TENT: (tent + 10) / SPEED, HALT: halt, AGAIN: halt + 1.6, THANKS: halt + 11.8, MAKER: halt + 17.2, OVER: halt + 27,
  };
})();

// They stop three times on the way, for the floor, the ducks and the glove, and are a little quicker in between,
// so they are never late for "And you", and the music still fits. x is where he stands, in px from the first step.
export type Stay = 'floor' | 'ducks' | 'glove';
const stopOf = (act: Act) => PARADE.stops[STOPS.findIndex((s) => s.act === act)]!;
const STAYS: Record<Stay, { x: number; secs: number }> = {
  floor: { x: stopOf('floor') - 205, secs: 5.4 }, ducks: { x: stopOf('ducks') + 330, secs: 2.8 }, glove: { x: stopOf('glove') - 135, secs: 6.1 },
};
const SLOW = PARADE.DAWN + 5, EVEN = PARADE.YOU, HELD = Object.values(STAYS);
export const PACE = ((EVEN - SLOW) * SPEED) / (EVEN - SLOW - HELD.reduce((n, s) => n + s.secs, 0));
// when he gets there, in seconds after the first step
export const arrives = (at: Stay): number => SLOW + (STAYS[at].x - SLOW * SPEED) / PACE + HELD.reduce((n, s) => n + (s.x < STAYS[at].x ? s.secs : 0), 0);
export const staysFor = (at: Stay): number => STAYS[at].secs;
function exactly(w: number): number {
  if (w <= SLOW || w >= EVEN) return w * SPEED;
  let left = w - SLOW, x = SLOW * SPEED;
  for (const s of [...HELD].sort((a, b) => a.x - b.x)) {
    const there = (s.x - x) / PACE;
    if (left <= there) return x + left * PACE;
    left -= there; x = s.x;
    if (left <= s.secs) return x;
    left -= s.secs;
  }
  return x + left * PACE;
}
// how far he has come. Nobody stops dead, so it is evened out over half a second
export function walked(w: number): number {
  let sum = 0;
  for (let i = -5; i <= 5; i++) sum += exactly(w + i * 0.05);
  return w < 1 ? w * SPEED : sum / 11;
}
