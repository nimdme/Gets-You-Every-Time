import { ROOMS } from './rooms/index.ts';
import { LINES, type LineId } from './story.ts';

// The history in the pause menu keeps everything that was said, and loses more and more of it, the way he does.
// It starts in Chapter 2 with a word here and there, and must look like a joke until the still water has shown the truth.
// Only after that does it really fall apart.
// Nothing is really lost: rest on a line for a moment and it comes back, though it takes longer the further it has gone.
// After the ending, every line is whole again.

// Each line goes in three steps, and no two at the same time:
// 1. a word is missing, wrong or scribbled over  2. the whole line is scribbled out, or he cannot remember it  3. nothing
export type Part = { text: string; as?: string; lost?: 'hole' | 'scribble' };
export type Harm = { step: 1; parts: Part[] } | { step: 2; note?: string } | { step: 3 };

// A word can come back wrong first.
export const WRONG: Partial<Record<LineId, [word: string, as: string]>> = {
  'intro.4': ['carnival', 'cardigan'],
  'horses': ['horses', 'houses'],
  'draw.build': ['nails', 'snails'],
  'wheel.top': ['heights', 'Tuesdays'],
  'light.sky': ['lanterns', 'little lights'],
  'drum.start': ['Stripes throw you, stars hold you', 'Stars throw you, stripes hold you'],
};
// What he writes instead of a line. Some lines have their own.
export const NOTES = ["Can't remember this one.", "No. It's gone.", 'I had it a second ago.', "It'll come to me.", 'Something funny. Everybody laughed.', "Didn't you say this already?", '?'];
export const OWN: Partial<Record<LineId, string>> = {
  'horses': 'Something about houses?', 'draw.build': 'Something with nails.', 'coat': 'Something about a coat.', 'mid.open': 'Somebody did the tickets.', 'watch.start': 'Somebody took something.',
  'light.sky': 'Lights. Lots of them.', 'intro.2': 'It was raining. Was it?', 'wheel.top': 'Up. Somewhere up.', 'mid.again': 'Have I told you about this floor already?',
};
// These never go. They are what still holds in "Good words", and the promise.
export const HOLDS: ReadonlySet<string> = new Set<LineId>(['intro.0', 'duck.fish', 'rain', 'promise']);

// always the same number for the same words, from 0 to 1
function chance(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// how much has gone by this room, from 0 to 1. The still water is in "Who is that"
const at = (id: string) => ROOMS.findIndex((r) => r.id === id);
const LOSS = ([['every-trick', 0], ['again', 0.1], ['wrong-balloons', 0.22], ['nobody', 0.38], ['lost', 0.55], ['who-is-that', 0.62], ['one-more-ride', 0.92], ['last-step', 1]] as const).map(([id, gone]) => [at(id), gone] as const);
export function lossAt(room: number): number {
  if (room <= LOSS[0]![0]) return 0;
  const i = LOSS.findIndex(([r]) => r >= room), [r1, b] = LOSS[i]!, [r0, a] = LOSS[i - 1] ?? [r1 - 1, b];
  return a + ((b - a) * (room - r0)) / (r1 - r0);
}

export function harmOf(id: LineId, saidIn: number, room: number, sameChapter: boolean): Harm | undefined {
  // what was said in this room is always there to read
  if (saidIn >= room || HOLDS.has(id)) return undefined;
  const age = lossAt(room) * (sameChapter ? 0.6 : 1) - chance(id) * 0.9;
  // once the drums have turned over, he remembers it the new way round
  if (age <= 0) return id === 'drum.start' && room > at('wrong-drums') ? { step: 1, parts: broken(id) } : undefined;
  if (age > 0.5) return { step: 3 };
  if (age > 0.27) return chance(`${id} note`) < 0.5 ? { step: 2, note: OWN[id] ?? NOTES[Math.floor(chance(`${id} which`) * NOTES.length)]! } : { step: 2 };
  return { step: 1, parts: broken(id) };
}
function broken(id: LineId): Part[] {
  const { text } = LINES[id], wrong = WRONG[id];
  if (wrong) { const [before, after] = text.split(wrong[0]); return [{ text: before! }, { text: wrong[0], as: wrong[1], lost: 'hole' }, { text: after! }]; }
  const words = text.split(' '), long = words.map((w, i) => ({ i, n: w.replace(/\W/g, '').length })).filter((w) => w.n > 3).sort((a, b) => chance(id + a.i) - chance(id + b.i));
  const at = long[0]?.i ?? 0;
  // a few words together under one scribble, or one or two holes
  if (chance(`${id} pen`) < 0.45) {
    const to = Math.min(words.length, at + 3), from = Math.max(0, to - 3);
    return [{ text: words.slice(0, from).join(' ') + (from ? ' ' : '') }, { text: words.slice(from, to).join(' '), lost: 'scribble' }, { text: (to < words.length ? ' ' : '') + words.slice(to).join(' ') }];
  }
  const holes = new Set(long.slice(0, words.length > 9 ? 2 : 1).map((w) => w.i));
  return words.flatMap((w, i): Part[] => {
    const [, word, tail] = /^(.*?)([.,?!]*)$/.exec(w)!, space = i < words.length - 1 ? ' ' : '';
    return holes.has(i) ? [{ text: word!, lost: 'hole' }, { text: tail! + space }] : [{ text: w + space }];
  });
}

// Said once, written down twice.
export const TWICE: LineId = 'mid.again';

// Notes on scraps of paper between the lines, each after the room it was found in.
// They have to work both ways too, and nobody signs them.
// The plainest ones wait until after the still water.
export interface Scrap { room: string; text: string; first: string; second: string }
export const SCRAPS: Scrap[] = [
  { room: 'ducks', text: 'Shoes first. THEN coat.', first: 'A note to a child, or a joke.', second: 'He leaves himself notes for getting dressed.' },
  { room: 'one-more-ride', text: 'Kettle. Turn it OFF.', first: 'Somebody is a bit forgetful.', second: 'The note by his kettle.' },
  { room: 'the-watch', text: 'Watch: not in the drawer.\nLooked twice.\nNot in the drawer.', first: 'Somebody looked hard for it.', second: 'He kept looking in the same drawer.' },
  { room: 'big-wheel', text: 'Thursday. Nobody came.', first: 'Closed for the winter.', second: 'The months without Wren.' },
  { room: 'whats-left', text: 'Watch: in the TOASTER.\nWho puts a watch in a toaster.', first: 'A mystery, solved.', second: 'He did.' },
  { room: 'who-is-that', text: 'Somebody nice came today.\nStayed all afternoon.\nAsk their name.', first: 'A visitor.', second: 'It was Wren.' },
  { room: 'who-is-that', text: 'Red scarf = good.', first: 'The scarf that catches you.', second: 'He does not have the name, but he knows the scarf.' },
  { room: 'who-is-that', text: 'If lost: stay put.\nThey always come.', first: 'The promise.', second: 'The promise, in his own hand.' },
];

// What the page shows, oldest first.
export type Entry = { kind: 'chapter'; chapter: number } | { kind: 'line'; id: LineId; harm?: Harm } | { kind: 'scrap'; text: string };
export function historyOf(heard: readonly (readonly [string, number])[], rooms: readonly { id: string; chapter: number }[], room: number, finished: boolean): Entry[] {
  const out: Entry[] = [], chapters = [...new Set(heard.map(([, r]) => rooms[r]!.chapter))].sort((a, b) => a - b);
  for (const chapter of chapters) {
    out.push({ kind: 'chapter', chapter });
    rooms.forEach((def, r) => {
      if (def.chapter !== chapter) return;
      for (const [id, at] of heard) {
        if (at !== r || !(id in LINES)) continue;
        const harm = finished ? undefined : harmOf(id as LineId, r, room, chapter === rooms[room]!.chapter), entry: Entry = { kind: 'line', id: id as LineId, ...(harm ? { harm } : {}) };
        out.push(entry, ...(id === TWICE ? [entry] : []));
      }
      for (const scrap of SCRAPS) if (scrap.room === def.id && (finished || room > r)) out.push({ kind: 'scrap', text: scrap.text });
    });
  }
  return out;
}
// under the page
export const footOf = (room: number, finished: boolean): string =>
  finished || room < at('cold-wind') ? 'Everything you have been told so far.' : room < at('whats-left') ? 'Most of what you have been told so far.' : room < at('one-more-ride') ? 'Some of what you have been told.' : 'What is left of it.';
