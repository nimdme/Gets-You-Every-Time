// Plays and records the music of the last scene and the credits, and prints how loud each part is.
// node scripts/compose.ts <samples-folder> <output-folder> [piece]
// It fetches the recordings the first time (about 500 MB), and needs GStreamer for the mp3.
// Everything is cued to src/content/cues.ts, so render again after changing a time there.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { TUNE } from '../src/audio/score.ts';
import { HELLO, LAST, PARADE, WATER } from '../src/content/cues.ts';
import { fetchSamples, Orchestra, RATE, writeWav, type Note, type Who } from './orchestra.ts';

// The harmony under the tune, one chord a bar: bass, then the inner voices from low to high.
// Sadder than the one in the game, and it takes longer to come home.
const HOME: [number, number[]][] = [
  [48, [55, 60, 64]], [45, [55, 60, 64]], [41, [57, 60, 64]], [43, [55, 59, 62]],
  [50, [57, 60, 65]], [47, [55, 62, 67]], [52, [55, 59, 67]], [45, [57, 60, 64]],
  [52, [55, 60, 67]], [41, [57, 60, 64]], [50, [57, 60, 65]], [43, [55, 60, 64]],
  [41, [56, 60, 62]], [43, [53, 59, 62]], [48, [55, 60, 64]], [48, [55, 60, 64]],
];
// a second voice that leans on the tune
const ANSWER: [number, number][][] = [
  [[64, 3]], [[67, 3]], [[69, 3]], [[67, 3]], [[69, 3]], [[71, 2], [69, 1]], [[71, 3]], [[72, 3]],
  [[72, 3]], [[69, 2], [71, 1]], [[72, 3]], [[67, 3]], [[68, 3]], [[67, 2], [65, 1]], [[64, 3]], [[64, 3]],
];

type More = { to?: number; by?: number; late?: number };
class Page {
  notes: Note[] = [];
  add(who: Who, at: number, len: number, midi: number, vel: number, { to, by = 0, late = 0 }: More = {}): this {
    // the bells sound an octave above what is written, like on a real one
    this.notes.push({ who, at: at + late, len, midi: midi + by + (who === 'glock' ? 12 : 0), vel, ...(to !== undefined ? { to } : {}) });
    return this;
  }
  // bars of the tune, from one bar to another. secs is the length of a bar
  tune(who: Who, at: number, secs: number, from: number, to: number, vel: number, more: More & { lean?: number } = {}): this {
    for (const [beat, midi, len] of TUNE) {
      const bar = Math.floor(beat / 3);
      if (bar < from || bar >= to) continue;
      // the first beat of a bar is a little stronger, high notes too
      this.add(who, at + (beat / 3 - from) * secs, (len / 3) * secs * 0.98, midi, Math.min(1, vel * (beat % 3 ? 0.88 : 1) * (1 + (midi - 76) * 0.012)), more);
    }
    return this;
  }
  chords(at: number, secs: number, bars: number[], vel: number, { by = 0, to = 1, violins = true, bass = true, up = 0 }: { by?: number; to?: number; violins?: boolean; bass?: boolean; up?: number } = {}): this {
    bars.forEach((bar, i) => {
      const [low, [a, b, c]] = HOME[bar]! as [number, [number, number, number]], t = at + i * secs, v = vel * (1 + ((to - 1) * i) / bars.length), swell = { by, to: 1 + (to - 1) / bars.length };
      const len = secs * 1.04;
      if (bass) this.add('bass', t, len, low - 12, v, swell);
      this.add('cellos', t, len, low, v, swell).add('cellos', t, len, a, v * 0.8, swell).add('violas', t, len, b, v * 0.85, swell);
      if (violins) this.add('violins', t, len, c + up, v * 0.75, swell);
    });
    return this;
  }
  answer(who: Who, at: number, secs: number, bars: number[], vel: number, more: More = {}): this {
    bars.forEach((bar, i) => { let t = at + i * secs; for (const [midi, len] of ANSWER[bar]!) { this.add(who, t, (len / 3) * secs * 1.02, midi, vel, more); t += (len / 3) * secs; } });
    return this;
  }
  gliss(at: number, secs: number, notes: number[], vel: number, more: More = {}): this {
    notes.forEach((m, i) => this.add('harp', at + (i / notes.length) * secs, 1.4, m, vel * (0.7 + (0.3 * i) / notes.length), more));
    return this;
  }
  ripple(who: Who, at: number, secs: number, bars: number[], vel: number, { by = 0 }: More = {}): this {
    bars.forEach((bar, i) => { const [low, [a, b, c]] = HOME[bar]! as [number, [number, number, number]]; [low, a, b, c, b, a].forEach((m, k) => this.add(who, at + (i + k / 6) * secs, secs * 0.6, m + 12, vel * (k ? 0.8 : 1), { by })); });
    return this;
  }
}
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
const WHITE = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];

// He is alone, then everyone comes. The jokes get a band. Tomas gets the cellos, Wren the violins, and they play together.
// Behind the tent it is only a piano. Then "Again!", a step higher, with everything.
function credits(): Page {
  const p = new Page(), { DAWN, YOU, TOMAS, WREN, TENT, HALT, AGAIN, MAKER } = PARADE;
  // one hand at first
  const slow = DAWN / 8;
  p.tune('piano', 0, slow, 0, 8, 0.42);
  for (const bar of [0, 1, 2, 3]) p.add('piano', bar * slow, slow * 1.6, HOME[bar]![0], 0.26);
  for (const bar of range(4, 8)) { const [low, [a, b]] = HOME[bar]! as [number, [number, number]]; p.add('piano', bar * slow, slow, low, 0.3).add('piano', (bar + 1 / 3) * slow, slow * 0.7, a, 0.22).add('piano', (bar + 2 / 3) * slow, slow * 0.5, b, 0.2); }
  p.chords(4 * slow, slow, range(4, 8), 0.2, { to: 2.1 });
  p.answer('fiddle', 5 * slow, slow, [5, 6, 7], 0.24, { to: 1.3 });
  p.gliss(DAWN - 1.5, 1.45, WHITE.slice(4), 0.5).add('swell', DAWN - 2.3, 2.3, 60, 0.4);

  // the parade: three times round, more of them each time
  const bar = (YOU - DAWN) / 48;
  for (let round = 0; round < 3; round++) {
    const at = DAWN + round * 16 * bar, full = round / 2;
    for (let i = 0; i < 16; i++) {
      const t = at + i * bar, [low, [a, b, c]] = HOME[i]! as [number, [number, number, number]], beat = bar / 3, one = low > 47 ? low - 12 : low;
      p.add('pizzLow', t, beat, one, 0.62);
      if (round) p.add('tuba', t, beat * 0.8, one, 0.42 + full * 0.15);
      for (const k of [1, 2]) { p.add('pizzMid', t + k * beat, beat, b, 0.4).add('pizzMid', t + k * beat, beat, c, 0.4).add('pizzHigh', t + k * beat, beat, a + 12, 0.32); if (round === 2) p.add('piano', t + k * beat, beat * 0.7, b, 0.3).add('piano', t + k * beat, beat * 0.7, c + 12, 0.28); }
      if (i % 4 === 0) p.add('triangle', t, 1, 60, 0.6);
      if (i % 4 === 3) p.add('pizzLow', t + beat * 2.5, beat * 0.5, low + 2, 0.4);
    }
    if (round === 0) {
      p.tune('clarinet', at, bar, 0, 16, 0.6, { by: -12 }).tune('fiddle', at + 8 * bar, bar, 8, 16, 0.5).tune('glock', at, bar, 0, 16, 0.32);
      p.chords(at + 8 * bar, bar, range(8, 16), 0.2, { bass: false, violins: false });
    } else if (round === 1) {
      p.tune('flute', at, bar, 0, 16, 0.62).tune('violins', at + 8 * bar, bar, 8, 16, 0.5).tune('clarinet', at, bar, 0, 8, 0.4, { by: -12 });
      p.answer('cellos', at, bar, range(0, 16), 0.42, { by: -12 }).ripple('harp', at + 8 * bar, bar, range(8, 16), 0.3);
      p.chords(at, bar, range(0, 16), 0.24, { bass: false, violins: false, to: 1.4 });
    } else {
      p.tune('violins', at, bar, 0, 16, 0.72).tune('flute', at, bar, 0, 16, 0.55, { by: 12 }).tune('glock', at, bar, 0, 16, 0.4).tune('violas', at, bar, 0, 16, 0.5, { by: -12 });
      p.answer('horn', at, bar, range(0, 16), 0.6).answer('cellos', at, bar, range(0, 16), 0.5, { by: -12 });
      p.chords(at, bar, range(0, 16), 0.34, { violins: false, to: 1.3 });
      for (const i of [0, 4, 8, 12, 14]) p.add('timpani', at + i * bar, 1.2, i === 12 ? 41 : 48, 0.5);
      p.add('splash', at, 3, 60, 0.5);
    }
    p.add('swell', at + 16 * bar - 2.2, 2.2, 60, round === 1 ? 0.5 : 0.25);
  }

  // and you: the jokes stop
  const you = (TOMAS - YOU) / 4;
  for (const [i, [low, inner, high]] of ([[41, [57, 60, 64], [69, 72]], [43, [55, 60, 65], [76, 74]], [40, [55, 59, 62], [71, 74]], [45, [55, 60, 64], [72, 71]]] as [number, number[], number[]][]).entries()) {
    const t = YOU + i * you;
    p.add('bass', t, you * 1.05, low - 12 < 28 ? low : low - 12, 0.3).add('cellos', t, you * 1.05, low, 0.32);
    inner.forEach((m, k) => p.add(k ? 'violas' : 'cellos', t, you * 1.05, m, 0.28));
    high.forEach((m, k) => p.add('fiddle', t + k * you * 0.6, you * (k ? 0.45 : 0.62), m, 0.42).add('piano', t + k * you * 0.6, you * 0.6, m, 0.3));
    p.add('piano', t, you, low, 0.3).add('piano', t + you / 3, you * 0.6, inner[1]!, 0.22);
  }

  // Tomas, low and steady
  const his = (WREN - TOMAS) / 4;
  p.tune('cellos', TOMAS, his, 0, 4, 0.66, { by: -24 }).tune('cellos', TOMAS, his, 0, 4, 0.5, { by: -12 }).tune('piano', TOMAS, his, 0, 4, 0.34, { by: -24 });
  p.chords(TOMAS, his, [0, 1, 2, 3], 0.26, { to: 1.5 }).ripple('harp', TOMAS, his, [0, 1, 2, 3], 0.26);

  // Wren takes it from him, and he stays underneath
  const hers = (TENT - WREN) / 8;
  p.tune('violins', WREN, hers, 4, 11, 0.62, { to: 1.12 }).tune('violins', WREN + 3 * hers, hers, 7, 11, 0.5, { by: 12 }).tune('flute', WREN + 4 * hers, hers, 8, 11, 0.6).tune('piano', WREN, hers, 4, 11, 0.4);
  p.answer('cellos', WREN, hers, range(4, 11), 0.62, { by: -12 }).answer('horn', WREN + 4 * hers, hers, [8, 9, 10], 0.62);
  p.chords(WREN, hers, range(4, 11), 0.36, { to: 2.1 }).ripple('harp', WREN, hers, range(4, 11), 0.34);
  for (const i of [4, 5, 6]) p.add('timpani', WREN + i * hers, 1.2, [52, 41, 50][i - 4]!, 0.45 + (i - 4) * 0.1);
  // one bar that leans on the door, and stops before it opens
  const lean = WREN + 7 * hers, wait = hers * 0.8;
  for (const [who, m, v] of [['bass', 31, 0.6], ['cellos', 43, 0.62], ['cellos', 50, 0.5], ['violas', 60, 0.55], ['violas', 65, 0.5], ['violins', 74, 0.6], ['violins', 79, 0.6], ['horn', 62, 0.55]] as [Who, number, number][]) p.add(who, lean, wait, m, v, { to: 1.5 });
  p.add('roll', lean, wait, 43, 0.45, { to: 1.8 }).add('swell', TENT - 2.45, 2.2, 60, 0.6);

  // out of the tent as they really are. The end of the tune, almost by itself
  const small = (HALT - TENT) / 3.1;
  p.tune('piano', TENT + 0.15, small, 12, 15, 0.36).tune('glock', TENT + 0.15, small, 12, 15, 0.2);
  for (const [i, [low, a, b]] of ([[41, 57, 60], [43, 53, 59], [36, 55, 64]] as const).entries()) { const t = TENT + 0.15 + i * small; p.add('piano', t, small * 1.3, low, 0.26).add('piano', t + small / 3, small, a, 0.2).add('piano', t + (small * 2) / 3, small * 0.4, b, 0.18).add('violas', t, small * 1.05, a, 0.12).add('violins', t, small * 1.05, b + 12, 0.1); }

  // "Again!"
  const D = 2, again = (MAKER - AGAIN) / 8;
  for (const [who, m] of [['cellos', 45], ['violas', 61], ['violas', 64], ['violins', 67]] as const) p.add(who, HALT + 0.1, AGAIN - HALT, m, 0.3, { to: 2.4 });
  p.gliss(AGAIN - 1.15, 1.1, WHITE.slice(6), 0.66, { by: D }).add('swell', AGAIN - 2.1, 2.1, 60, 0.6).add('roll', AGAIN - 1.3, 1.25, 45, 0.4, { to: 2 });
  const last = [0, 1, 2, 3, 10, 11, 12, 13];
  for (const [at, from, to] of [[AGAIN, 0, 4], [AGAIN + 4 * again, 10, 14]] as const) {
    p.tune('violins', at, again, from, to, 0.86, { by: D }).tune('violins', at, again, from, to, 0.72, { by: D + 12 }).tune('violas', at, again, from, to, 0.66, { by: D - 12 }).tune('flute', at, again, from, to, 0.7, { by: D + 12 }).tune('glock', at, again, from, to, 0.45, { by: D }).tune('piano', at, again, from, to, 0.55, { by: D });
  }
  p.answer('horn', AGAIN, again, last, 0.8, { by: D }).answer('cellos', AGAIN, again, last, 0.72, { by: D - 12 });
  p.chords(AGAIN, again, last, 0.6, { by: D, to: 1.25, up: 0 }).ripple('harp', AGAIN, again, last, 0.5, { by: D });
  last.forEach((b, i) => { const m = HOME[b]![0] + D; p.add('timpani', AGAIN + i * again, 1.4, m > 54 ? m - 12 : m, i % 4 ? 0.5 : 0.75).add('tuba', AGAIN + i * again, again * 0.5, m > 47 ? m - 12 : m, 0.5); });
  p.add('splash', AGAIN, 4, 60, 0.75).add('splash', AGAIN + 4 * again, 4, 60, 0.6);
  p.add('roll', MAKER - again, again * 0.96, 45, 0.5, { to: 1.7 }).add('swell', MAKER - 2.3, 2.3, 60, 0.7).gliss(MAKER - 1.1, 1.05, WHITE.slice(4), 0.6, { by: D });

  // home, and the lights of the sign
  for (const [who, m, v] of [['bass', 26, 0.7], ['cellos', 38, 0.7], ['cellos', 50, 0.6], ['violas', 57, 0.62], ['violas', 62, 0.6], ['violins', 66, 0.6], ['violins', 74, 0.7], ['violins', 86, 0.45], ['horn', 57, 0.7], ['horn', 66, 0.6], ['flute', 86, 0.5]] as [Who, number, number][]) p.add(who, MAKER, 4.6, m, v, { to: 0.22 });
  p.add('timpani', MAKER, 2, 38, 0.85).add('splash', MAKER, 5, 60, 0.8).add('piano', MAKER, 5, 38, 0.6).add('piano', MAKER, 5, 74, 0.5);
  [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, i) => p.add('harp', MAKER + 0.25 + i * 0.17, 2, m, 0.42 - i * 0.02));
  // somebody starts it again, very quietly
  p.tune('glock', MAKER + 5.3, 1.9, 0, 1, 0.3, { by: D }).add('glock', MAKER + 7.2, 2, 74, 0.26).add('piano', MAKER + 7.2, 3, 50, 0.24).add('piano', MAKER + 7.2, 3, 57, 0.16);
  return p;
}

// He asks. It never quite comes home: it stops on the note before, and waits with him.
function looking(): Page {
  const p = new Page(), from = LAST.ROOM, bar = (LAST.WAIT - from) / 16, at = (n: number) => n * bar;
  const low = (n: number, notes: number[], vel: number, bars = 1, to = 1) => notes.forEach((m, i) => p.add(i === 0 ? 'bass' : i < 3 ? 'cellos' : 'violas', at(n), bars * bar * 1.04, m, vel, { to }));
  // the room
  low(0, [33, 45, 52], 0.16, 2, 1.5); p.add('violas', at(1), bar * 1.05, 60, 0.14);
  // somebody
  low(2, [29, 41, 57, 60], 0.24); low(3, [31, 43, 55, 59], 0.24);
  p.tune('piano', at(2) + 0.2, bar * 1.05, 0, 2, 0.4);
  // a little one, with a red balloon
  low(4, [36, 48, 55, 64], 0.24); low(5, [33, 45, 55, 60], 0.24);
  p.tune('fiddle', at(4), bar, 2, 4, 0.4).tune('glock', at(4), bar, 2, 4, 0.16); for (const [i, m] of [60, 64, 67, 72, 76].entries()) p.add('harp', at(4) + i * 0.16, 1.6, m, 0.26);
  // falling, one step at a time
  [[29, 41, 57, 60], [28, 40, 55, 59], [26, 38, 53, 57]].forEach((c, i) => low(6 + i, c, 0.3 + i * 0.03));
  [[76, 72], [74, 71], [72, 69]].forEach(([a, b], i) => p.add('cellos', at(6 + i), bar * 0.62, a! - 12, 0.46).add('cellos', at(6 + i + 0.6), bar * 0.45, b! - 12, 0.38).add('piano', at(6 + i), bar, a!, 0.3).add('piano', at(6 + i + 0.6), bar * 0.6, b!, 0.24));
  p.add('timpani', at(6), 1.4, 41, 0.22).add('timpani', at(8), 1.4, 38, 0.26);
  // I know you did
  low(9, [28, 40, 55, 60, 67], 0.3); p.add('violins', at(9), bar * 1.05, 72, 0.26, { to: 1.3 }); low(10, [29, 41, 57, 60, 65], 0.32); p.add('violins', at(10), bar * 1.05, 76, 0.28);
  // the promise, up to the note where it always breaks off
  low(11, [26, 38, 53, 57, 65], 0.36, 1, 1.2); low(12, [31, 43, 53, 59], 0.36, 1, 0.8);
  p.tune('fiddle', at(11), bar, 12, 14, 0.52).tune('violins', at(11), bar, 12, 14, 0.36, { by: -12 }).tune('piano', at(11), bar, 12, 14, 0.32);
  // did I ever find them?
  low(13, [31, 43, 55, 60], 0.24, 3.4, 0.7); p.add('violins', at(13), bar * 3.4, 74, 0.2, { to: 0.8 });
  for (const n of [14, 14.42, 15, 15.42]) p.add('timpani', at(n), 1, 43, n % 1 ? 0.12 : 0.18);
  return p;
}
// Goes round until he reaches out. Two heartbeats and one held note.
const WAITING = 8;
function waiting(): Page {
  const p = new Page();
  for (const turn of [-1, 0, 1, 2]) {
    const at = turn * WAITING;
    for (const [who, m, v] of [['bass', 31, 0.2], ['cellos', 43, 0.2], ['violas', 55, 0.18], ['violins', 74, 0.18]] as const) p.add(who, at, WAITING * 1.03, m, v);
    p.add('violas', at, WAITING / 2, 60, 0.18).add('violas', at + WAITING / 2, WAITING / 2, 59, 0.18);
    for (const k of [0, 1, 2, 3]) p.add('timpani', at + k * 2, 1, 43, 0.2).add('timpani', at + k * 2 + 0.36, 1, 43, 0.13);
    p.add('piano', at + 2, 3, 67, 0.16).add('piano', at + 6, 3, 74, 0.16);
  }
  return p;
}
// Their hands meet, and it comes home. Then the number, going down until nothing is left.
function found(): Page {
  const p = new Page(), zero = LAST.TRUTH, bar = (LAST.EVERY + 0.2 - zero) / 7, at = (n: number) => n * bar;
  p.gliss(0.1, bar * 0.95, WHITE.slice(2, 18), 0.4).add('swell', at(1) - 2.2, 2.2, 60, 0.45);
  for (const [who, m] of [['bass', 31], ['cellos', 43], ['violas', 59], ['violas', 65], ['violins', 74]] as const) p.add(who, 0, bar * 1.03, m, 0.24, { to: 2.2 });
  p.tune('violins', at(1), bar, 8, 14, 0.72, { to: 1.06 }).tune('violins', at(3), bar, 10, 14, 0.52, { by: 12 }).tune('fiddle', at(1), bar, 8, 14, 0.6).tune('piano', at(1), bar, 8, 14, 0.5).tune('flute', at(3), bar, 10, 14, 0.5);
  p.answer('cellos', at(1), bar, range(8, 14), 0.7, { by: -12 }).answer('horn', at(3), bar, range(10, 14), 0.6);
  p.chords(at(1), bar, range(8, 14), 0.48, { to: 1.4 }).ripple('harp', at(1), bar, range(8, 14), 0.36);
  [[1, 40], [2, 41], [3, 50], [4, 43], [5, 41], [6, 43]].forEach(([n, m]) => p.add('timpani', at(n!), 1.4, m!, 0.42));
  p.add('splash', at(1), 4, 60, 0.4).add('roll', at(6), bar * 0.94, 43, 0.35, { to: 1.5 }).add('swell', at(7) - 2.2, 2.2, 60, 0.35);
  // "Every time."
  for (const [who, m, v] of [['bass', 24 + 12, 0.42], ['cellos', 48, 0.5], ['cellos', 55, 0.42], ['violas', 60, 0.46], ['violas', 64, 0.42], ['violins', 72, 0.5], ['violins', 84, 0.26], ['horn', 60, 0.4]] as [Who, number, number][]) p.add(who, at(7), 5.6, m, v, { to: 0.3 });
  p.add('piano', at(7), 5, 72, 0.46).add('piano', at(7), 5, 36, 0.4).add('timpani', at(7), 2, 48, 0.4); [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => p.add('harp', at(7) + 0.3 + i * 0.24, 2, m, 0.3 - i * 0.015));

  // he hums the first half, and loses it
  const his = LAST.HIS - zero, slow = (LAST.WRENS - LAST.HIS) / 6;
  p.tune('cellos', his, slow, 0, 4, 0.5, { by: -24 }).tune('piano', his, slow, 0, 5, 0.34, { by: -24 });
  p.add('cellos', his + 4 * slow, slow * 0.9, 53, 0.36, { to: 0.3 });
  p.chords(his, slow, [0, 1, 2, 3], 0.2).add('violas', his + 4 * slow, slow * 2, 57, 0.18, { to: 0.4 }).add('violins', his + 4 * slow, slow * 2, 62, 0.16, { to: 0.4 });
  // Wren finishes it, and he comes back in underneath
  const hers = LAST.WRENS - zero, near = (LAST.COUNT - LAST.WRENS) / 6;
  p.tune('fiddle', hers, near, 4, 8, 0.5).tune('piano', hers, near, 4, 8, 0.34).tune('violins', hers, near, 4, 8, 0.28, { by: -12 });
  p.answer('cellos', hers + near, near, [5, 6, 7], 0.46, { by: -12 }).chords(hers, near, range(4, 7), 0.28, { to: 1.2 }).ripple('harp', hers, near, range(4, 7), 0.24);
  for (const [who, m] of [['bass', 36], ['cellos', 48], ['cellos', 55], ['violas', 64], ['violins', 72]] as const) p.add(who, hers + 3 * near, near * 3.3, m, 0.3, { to: 0.45 });

  // the number. The bass walks down, and so does everything else
  const count = LAST.COUNT - zero, step = 2.1;
  ([[33, [57, 60, 64], 76], [31, [55, 59, 64], 74], [29, [57, 60, 64], 72], [28, [55, 59, 64], 71], [26, [53, 57, 62], 69], [28, [55, 59, 62], 67], [29, [53, 57, 60], 65]] as [number, number[], number][]).forEach(([low, inner, high], i) => {
    const t = count + i * step, v = 0.34 * (1 - Math.max(0, i - 3) * 0.2);
    p.add('bass', t, step * 1.05, low, v).add('cellos', t, step * 1.05, low + 12, v);
    inner.forEach((m, k) => p.add(k ? 'violas' : 'cellos', t, step * 1.05, m, v * 0.85));
    p.add('violins', t, step * 1.05, high, v * 1.05).add('piano', t + 0.05, step, high, v * 0.95).add('piano', t + step / 2, step * 0.6, inner[1]! + 12, v * 0.6);
  });
  for (const [i, m] of [84, 81, 79, 76, 74, 72, 69, 67, 64, 62, 60].entries()) p.add('harp', count + 10 + i * 0.45, 1.4, m, 0.3 - i * 0.012);
  // held until the mornings begin, so the music never stops
  for (const [who, m] of [['cellos', 43], ['cellos', 50], ['violas', 59], ['violas', 65]] as const) p.add(who, count + 14.2, 5, m, 0.17, { to: 1.2 });
  p.add('piano', count + 15.2, 2.5, 55, 0.2);
  return p;
}
// The mornings. Once through the whole tune without a break, while the year goes round and round: a piano,
// then more and more of them, and then only a few again when he asks.
function mornings(): Page {
  const p = new Page(), zero = LAST.MORNING, talk = LAST.DAYS[2] - zero + HELLO + 4, turn = talk / 16, at = (n: number) => n * turn;
  p.tune('piano', 0, turn, 0, 16, 0.34).ripple('harp', 0, turn, range(0, 15), 0.15);
  p.chords(0, turn, range(0, 5), 0.17, { bass: false, violins: false, to: 1.25 });
  p.answer('fiddle', at(3), turn, [3, 4], 0.2);
  // the years
  p.chords(at(5), turn, range(5, 13), 0.22, { to: 1.75 }).tune('violins', at(6), turn, 6, 13, 0.3, { to: 1.1 }).answer('cellos', at(6), turn, range(6, 13), 0.32, { by: -12 }).tune('flute', at(8), turn, 8, 13, 0.26);
  p.gliss(at(8) - 1.2, 1.15, WHITE.slice(5, 18), 0.24).add('swell', at(10) - 2, 2, 60, 0.18);
  p.chords(at(13), turn, [13, 14, 15], 0.24, { bass: false, to: 0.6 }).answer('fiddle', at(13), turn, [13, 14], 0.26, { to: 0.7 });
  // the third one stays: they talk
  const bar = (LAST.STORY - zero - 1 - talk) / 8;
  p.tune('piano', talk, bar, 4, 12, 0.32).chords(talk, bar, range(4, 12), 0.17, { to: 2 }).answer('fiddle', talk + 4 * bar, bar, range(8, 12), 0.3);
  // Eyes closed. A music box, the way the game began, and this time it plays to the end: slower and slower, and home.
  const story = LAST.STORY - zero - 0.8, home = LAST.HOME - zero, box = (home - story) / 6.7;
  let beat = story;
  for (const [from, to, slow] of [[8, 12, 1], [12, 13, 1.2], [13, 14, 1.5]] as const) {
    p.tune('glock', beat, box * slow, from, to, 0.34).tune('harp', beat, box * slow, from, to, 0.28).tune('piano', beat, box * slow, from, to, 0.2, { by: -12 });
    p.chords(beat, box * slow, range(from, to), 0.19, { to: 1.2 });
    beat += (to - from) * box * slow;
  }
  p.add('swell', home - 2.2, 2.2, 60, 0.2);
  for (const [who, m, v] of [['bass', 36, 0.3], ['cellos', 48, 0.34], ['cellos', 55, 0.28], ['violas', 64, 0.28], ['violins', 72, 0.32]] as const) p.add(who, home, 6.2, m, v, { to: 0.12 });
  p.add('piano', home, 6, 36, 0.3).add('piano', home, 6, 60, 0.28).add('glock', home, 5, 72, 0.32);
  [48, 55, 60, 64, 67, 72, 76, 79].forEach((m, i) => p.add('harp', home + 0.15 + i * 0.3, 4, m, 0.28 - i * 0.015));
  p.add('glock', home + 3.2, 3.5, 84, 0.2);
  return p;
}

// The still water. Two low notes and a question, then the reflection changes and everybody comes in under the tune.
// It must not come home at the end: that is kept for the last scene.
function water(): Page {
  const p = new Page(), { CHANGE, BACK, END } = WATER, bar = (BACK - CHANGE) / 7, at = (n: number) => CHANGE + n * bar;
  // looking down
  for (const [who, m] of [['bass', 33], ['cellos', 45], ['cellos', 52]] as const) p.add(who, 0, 2, m, 0.2, { to: 1.3 });
  for (const [i, m] of [79, 76, 72].entries()) p.add('piano', 0.35 + i * 0.6, 2, m, 0.34).add('glock', 0.35 + i * 0.6, 2, m, 0.12);
  for (const [who, m, v] of [['bass', 31, 0.26], ['cellos', 43, 0.28], ['cellos', 50, 0.24], ['violas', 60, 0.24], ['violas', 65, 0.22], ['violins', 74, 0.26]] as const) p.add(who, 1.95, CHANGE - 2, m, v, { to: 1.7 });
  p.gliss(CHANGE - 1.05, 1, WHITE.slice(5), 0.3);

  // it changes, and then the picture turns over
  p.tune('violins', at(0), bar, 0, 4, 0.8, { to: 1.08 }).tune('violas', at(0), bar, 0, 4, 0.6, { by: -12 }).tune('fiddle', at(0), bar, 0, 4, 0.66).tune('piano', at(0), bar, 0, 4, 0.56);
  p.tune('flute', at(2), bar, 2, 4, 0.52, { by: 12 }).tune('glock', at(0), bar, 0, 2, 0.24).answer('cellos', at(0), bar, range(0, 4), 0.6, { by: -12 }).answer('horn', at(2), bar, [2, 3], 0.6);
  p.chords(at(0), bar, range(0, 4), 0.6, { to: 1.15 }).ripple('harp', at(0), bar, range(0, 4), 0.38);
  p.add('splash', at(0), 4, 60, 0.6).add('timpani', at(0), 1.6, 48, 0.66).add('timpani', at(2), 1.4, 41, 0.46).add('timpani', at(3), 1.4, 43, 0.5);
  p.add('roll', at(4) - 1.2, 1.15, 43, 0.22, { to: 1.7 }).gliss(at(4) - 0.95, 0.9, WHITE.slice(8), 0.5);

  // he is the tall one: everybody
  const all = [8, 9, 10];
  p.tune('violins', at(4), bar, 8, 11, 0.86, { to: 1.06 }).tune('violins', at(4), bar, 8, 11, 0.7, { by: 12 }).tune('violas', at(4), bar, 8, 11, 0.64, { by: -12 }).tune('flute', at(4), bar, 8, 11, 0.6, { by: 12 }).tune('piano', at(4), bar, 8, 11, 0.55).tune('glock', at(4), bar, 8, 11, 0.32);
  p.answer('horn', at(4), bar, all, 0.78).answer('cellos', at(4), bar, all, 0.74, { by: -12 }).chords(at(4), bar, all, 0.6, { to: 1.15 }).ripple('harp', at(4), bar, all, 0.46);
  [[0, 40], [1, 41], [2, 50]].forEach(([n, m]) => p.add('timpani', at(4 + n!), 1.5, m!, n ? 0.56 : 0.76));
  p.add('splash', at(4), 5, 60, 0.7);

  // the right way up again. One violin and a piano, and it stops on the way home
  const rest = END - BACK;
  for (const [who, m, v] of [['bass', 41, 0.42], ['cellos', 53, 0.42], ['cellos', 57, 0.38], ['violas', 60, 0.38]] as const) p.add(who, BACK + 0.05, rest * 0.52, m, v, { to: 0.6 });
  p.add('fiddle', BACK + 0.05, rest * 0.52, 76, 0.6, { to: 0.75 }).add('piano', BACK + 0.05, 2, 76, 0.46).add('piano', BACK + 0.65, 1.6, 72, 0.24).add('piano', BACK + 1.25, 1.6, 69, 0.22);
  for (const [who, m, v] of [['bass', 31, 0.2], ['cellos', 43, 0.22], ['violas', 55, 0.2], ['violas', 59, 0.18]] as const) p.add(who, BACK + rest * 0.53, rest * 0.6, m, v, { to: 0.4 });
  p.add('fiddle', BACK + rest * 0.53, rest * 0.6, 74, 0.34, { to: 0.3 }).add('piano', BACK + rest * 0.53, 2.4, 74, 0.28).add('piano', BACK + rest * 0.8, 2.4, 79, 0.2);
  return p;
}

const PIECES: Record<string, { page: () => Page; secs: number; loud: number; cut?: number }> = {
  parade: { page: credits, secs: PARADE.OVER + 3, loud: -14.5 },
  water: { page: water, secs: WATER.END + 2.5, loud: -15.5 },
  looking: { page: looking, secs: LAST.WAIT - LAST.ROOM + 2.5, loud: -18.5 },
  waiting: { page: waiting, secs: WAITING * 2 + 4, loud: -22, cut: WAITING * 1.75 },
  found: { page: found, secs: LAST.MORNING - LAST.TRUTH + 3, loud: -15.5 },
  mornings: { page: mornings, secs: LAST.END - LAST.MORNING + 5, loud: -18.5 },
};
export const score = (name: string) => PIECES[name]!.page().notes;

if (import.meta.main) {
  const [samples, out, only] = process.argv.slice(2);
  mkdirSync(out!, { recursive: true });
  await fetchSamples(samples!);
  const band = new Orchestra(samples!);
  for (const [name, { page, secs, loud, cut }] of Object.entries(PIECES)) {
    if (only && !only.split(',').includes(name)) continue;
    let [l, r] = band.render(page().notes, secs, { loud });
    // the game repeats 4 s to 12 s of this one, see LOOP in audio.ts
    if (cut) { const n = Math.round(cut * RATE); l = l.slice(0, n); r = r.slice(0, n); }
    writeWav(`${out}/${name}.wav`, [l, r]);
    const w = 5 * RATE, levels = Array.from({ length: Math.ceil(l.length / w) }, (_, i) => { let s = 0, k = 0, peak = 0; for (let j = i * w; j < Math.min(l.length, (i + 1) * w); j++) { s += (l[j]! ** 2 + r[j]! ** 2) / 2; k++; peak = Math.max(peak, Math.abs(l[j]!), Math.abs(r[j]!)); } return `${(10 * Math.log10(s / k + 1e-9)).toFixed(0)}/${peak.toFixed(2)}`; });
    try { execFileSync('gst-launch-1.0', ['-q', 'filesrc', `location=${out}/${name}.wav`, '!', 'wavparse', '!', 'audioconvert', '!', 'lamemp3enc', 'target=bitrate', `bitrate=${name === 'parade' ? 160 : 128}`, 'cbr=true', '!', 'xingmux', '!', 'filesink', `location=${out}/${name}.mp3`]); } catch { console.log('no mp3: GStreamer with lamemp3enc is missing'); }
    console.log(`${name}: ${(l.length / RATE).toFixed(1)} s, ${(statSync(`${out}/${name}.mp3`).size / 1e6).toFixed(2)} MB\n  every 5 s, average dB/peak: ${levels.join(' ')}`);
  }
}
