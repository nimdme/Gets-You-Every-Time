/**
 * The game has one tune, an original waltz, and every chapter plays it differently.
 * SPOILER: in the ending he hums it and loses it, which only works if players know it by then.
 * This file is only data and arithmetic, so tests can check it for wrong notes.
 */
export type Voice = 'box' | 'toy' | 'organ' | 'pizz' | 'piano' | 'strings';
export interface Note {
  /** Beat within the tune, and length in beats. */
  at: number; len: number; midi: number; voice: Voice; gain: number;
  /** Part of the melody. Left out when the music is hushed. */
  tune?: boolean;
  /** Only heard high up in a climb. */
  high?: boolean;
  /** A joke: a wrong note that is put right at once. */
  slip?: boolean;
}
export const BEATS = 48;
export const TUNE: [beat: number, midi: number, length: number][] = [
  [0, 79, 2], [2, 76, 1], [3, 72, 2], [5, 74, 1], [6, 76, 1], [7, 77, 1], [8, 76, 1], [9, 74, 3],
  [12, 77, 2], [14, 74, 1], [15, 71, 2], [17, 72, 1], [18, 74, 1], [19, 76, 1], [20, 74, 1], [21, 72, 3],
  [24, 79, 2], [26, 76, 1], [27, 72, 2], [29, 76, 1], [30, 81, 1], [31, 79, 1], [32, 77, 1], [33, 76, 3],
  [36, 77, 1], [37, 76, 1], [38, 74, 1], [39, 71, 2], [41, 74, 1], [42, 72, 5],
];
/** One chord root for each bar. */
const ROOTS = [48, 48, 48, 55, 53, 55, 55, 48, 48, 48, 53, 48, 53, 55, 48, 48];
/** Seconds for each beat. */
export const PACE: Record<number, number> = { 1: 0.4, 2: 0.36, 3: 0.44, 4: 0.62, 5: 0.5 };
/** How much each chapter echoes. Empty places echo more. */
export const ECHO: Record<number, number> = { 1: 0.12, 2: 0.08, 3: 0.3, 4: 0.5, 5: 0.26 };
/** Beats of the melody that are gone. Chapter 1 and Chapter 5 have them all. */
const FORGOTTEN: Record<number, number[]> = { 2: [7, 17, 29, 38], 3: [2, 5, 7, 8, 14, 17, 19, 20, 26, 29, 31, 32, 37, 38, 41] };
const KEPT = [[0, 3, 12, 15, 24, 30, 42], [0, 12, 24, 42]];
const SLIPS = [6, 19, 36];

/** The quarrel is in the minor. Everything else is in C major. */
export const shade = (chapter: number, midi: number) => (chapter === 3 && [4, 9].includes(midi % 12) ? midi - 1 : midi);
/** Root, third and fifth of the chord in a bar. */
export const chordAt = (chapter: number, bar: number) => { const r = ROOTS[bar % 16]!; return [r, r + 4, r + 7].map((m) => shade(chapter, m)) as [number, number, number]; };

/** The whole tune as a chapter plays it. Every second time through is a little different. */
export function arrange(chapter: number, pass: number): Note[] {
  const out: Note[] = [], odd = pass % 2;
  const add = (voice: Voice, at: number, len: number, midi: number, gain: number, more: Partial<Note> = {}) => out.push({ voice, at, len, midi, gain, ...more });
  const tune = { tune: true };
  for (let bar = 0; bar < 16; bar++) {
    const b = bar * 3, [root, third, fifth] = chordAt(chapter, bar);
    if (chapter === 1) {
      // A fairground organ: oom-pah-pah.
      add('organ', b, 0.8, root, 0.13);
      for (const k of [1, 2]) for (const m of [third, fifth]) add('organ', b + k, 0.35, m + 12, 0.045);
      if (odd) [root, third, fifth].forEach((m, k) => add('box', b + k + 0.5, 0.5, m + 36, 0.05));
    } else if (chapter === 2) {
      add('pizz', b, 0.5, bar % 2 ? fifth - 12 : root, 0.34);
      for (const m of [third, fifth]) { add('pizz', b + 1, 0.4, m + 12, 0.12); add('pizz', b + 2, 0.4, m + 12, 0.12); }
      if (bar % 4 === 3) add('pizz', b + 2.66, 0.3, root + 12, 0.16);
    } else if (chapter === 3) {
      add('strings', b, 3, root - 12, 0.2);
      for (let k = 0; k < 3; k++) add('piano', b + k, 1, k ? fifth - 12 : root - 12, 0.09);
      for (const m of [root, third, fifth]) add('strings', b, 3, m + 12, 0.055, { high: true });
    } else if (chapter === 4) {
      if (bar % 4 === 0) { add('piano', b, 5, root - 12, 0.12); add('piano', b + 1, 4, fifth - 12, 0.06); }
    } else {
      add('piano', b, 2.4, root - 12, 0.14);
      for (const m of [root, third, fifth]) add('strings', b, 3, m + (odd ? 12 : 0), 0.05);
      for (const [k, m] of [[1, third], [2, fifth]] as const) add('piano', b + k, 1, m, 0.05);
    }
  }
  for (const [at, plain, len] of TUNE) {
    const midi = shade(chapter, plain);
    if (FORGOTTEN[chapter]?.includes(at)) continue;
    if (chapter === 1) add('box', at, len, midi, 0.3, tune);
    else if (chapter === 2) {
      const slip = odd && SLIPS.includes(at);
      if (slip) add('toy', at, 0.3, midi + 1, 0.24, { ...tune, slip: true });
      add('toy', at + (slip ? 0.36 : 0), len, midi, 0.32, tune);
    } else if (chapter === 3) {
      if (KEPT[0]!.includes(at)) add('piano', at, len, midi - 12, 0.2, tune);
      add('strings', at, len, midi, 0.13, { ...tune, high: true });
    } else if (chapter === 4) { if (KEPT[odd]!.includes(at)) add('piano', at, len + 1, midi, 0.3, tune); }
    else { add('piano', at, len, midi, 0.3, tune); if (odd) add('box', at, len, midi, 0.1, tune); }
  }
  return out;
}
/** After he is found: the melody comes back by itself, one note at a time, and then something holds it up. */
export function returning(): Note[] {
  return [
    ...TUNE.map(([at, midi, len]): Note => ({ at, len: len + 0.5, midi, voice: 'box', gain: 0.26, tune: true })),
    ...Array.from({ length: 12 }, (_, i) => i + 4).flatMap((bar) => chordAt(5, bar).map((midi): Note => ({ at: bar * 3, len: 3, midi, voice: 'strings', gain: 0.04 }))),
  ];
}

/** What plays over the credits: the song "Home Was You", or our own waltz as a party. See `Audio.creditsMusic`. */
export const CREDITS_MUSIC = 'song' as 'song' | 'waltz';
/** Seconds for each beat of the parade. */
export const PARADE = 0.42;
/**
 * The whole carnival plays the tune together. It starts as one music box, and every
 * chapter's instruments join in. `size` runs from 0 (alone) to 4 (everybody).
 */
export function parade(size: number): Note[] {
  const out: Note[] = [], add = (voice: Voice, at: number, len: number, midi: number, gain: number, tune = false) => out.push({ voice, at, len, midi, gain, ...(tune ? { tune } : {}) });
  for (let bar = 0; bar < 16; bar++) {
    const b = bar * 3, [root, third, fifth] = chordAt(1, bar);
    if (size >= 1) { add('piano', b, 2.4, root - 12, 0.12); for (const k of [1, 2]) for (const m of [third, fifth]) add('pizz', b + k, 0.4, m + 12, 0.09); }
    if (size >= 2) { add('pizz', b, 0.5, root, 0.24); if (bar % 4 === 3) add('pizz', b + 2.5, 0.3, fifth, 0.14); }
    if (size >= 3) { add('organ', b, 0.8, root, 0.08); for (const k of [1, 2]) for (const m of [third, fifth]) add('organ', b + k, 0.3, m + 12, 0.028); }
    if (size >= 4) { for (const m of [root, third, fifth]) add('strings', b, 3, m + 12, 0.035); [root, third, fifth].forEach((m, k) => add('box', b + k + 0.5, 0.5, m + 36, 0.045)); }
  }
  for (const [at, midi, len] of TUNE) {
    add('box', at, len, midi, size > 2 ? 0.2 : 0.28, true);
    if (size >= 2) add('toy', at, len, midi, 0.14, true);
    if (size >= 3) add('piano', at, len, midi - 12, 0.13, true);
    if (size >= 4) add('strings', at, len, midi, 0.07, true);
  }
  return out;
}

export type Phrase = 'look' | 'fall' | 'promise' | 'truth' | 'his' | 'wrens' | 'again';
const song = (from: number, to: number, voice: Voice, gain: number, by = 0): Note[] => TUNE.filter(([at]) => at >= from && at < to).map(([at, midi, len]) => ({ at: at - from, len, midi: midi + by, voice, gain, tune: true }));
const under = (at: number, len: number, notes: number[], gain: number): Note[] => notes.map((midi) => ({ at, len, midi, voice: 'strings', gain }));
/**
 * SPOILERS. The last scene, in short phrases that start with the pictures they belong to, so sound
 * and picture cannot drift apart. The tune breaks off three times. It is only finished when they touch.
 */
export const LAST: Record<Phrase, { pace: number; notes: Note[] }> = {
  look: { pace: 0.66, notes: [...song(0, 5, 'piano', 0.2), ...under(0, 6, [48, 55], 0.035)] },
  fall: { pace: 0.72, notes: [...under(0, 4, [57, 60, 64], 0.035), ...under(4, 5, [53, 57, 60], 0.035), ...([[1, 76, 2], [3, 72, 1], [4, 69, 4]] as const).map(([at, midi, len]): Note => ({ at, midi, len, voice: 'piano', gain: 0.16, tune: true }))] },
  // It stops on the note before home.
  promise: { pace: 0.7, notes: [...song(36, 41, 'piano', 0.2), ...under(0, 3, [53, 57, 60], 0.035), ...under(3, 6, [55, 59, 62], 0.035)] },
  // It goes on from where it always broke off, and comes home as Wren answers.
  truth: { pace: 0.5, notes: [
    ...song(24, 48, 'piano', 0.27), ...song(24, 48, 'box', 0.1), ...song(24, 48, 'strings', 0.05),
    ...Array.from({ length: 6 }, (_, i) => [...under(i * 3, 3, chordAt(5, i + 8), 0.03 + i * 0.006), { at: i * 3, len: 2.6, midi: chordAt(5, i + 8)[0] - 12, voice: 'piano' as const, gain: 0.13 }]).flat(),
    ...under(18, 9, [48, 55, 64, 72], 0.045), { at: 18, len: 8, midi: 36, voice: 'piano', gain: 0.14 },
    ...[84, 88, 91].map((midi, i): Note => ({ at: 20 + i, len: 4, midi, voice: 'box', gain: 0.09 })),
  ] },
  // His hand remembers it, low and slow, as far as the second line. Then it is gone.
  his: { pace: 0.7, notes: song(0, 15, 'piano', 0.26, -24) },
  // Wren picks it up where he left off.
  wrens: { pace: 0.64, notes: [...song(12, 24, 'piano', 0.24), ...[4, 5, 6].flatMap((bar, i) => under(i * 3, 3, chordAt(5, bar), 0.035)), ...under(9, 6, [48, 55, 64], 0.04)] },
  again: { pace: 0.5, notes: song(0, 5, 'box', 0.24) },
};
