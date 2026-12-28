import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { arrives, LAST, PARADE, SPEED, staysFor, TALK_DAY, VISITS, walked, WATER } from '../../src/content/cues.ts';
import { score } from '../../scripts/compose.ts';
import { arrange, BEATS, chordAt, PACE, parade, returning, shade, TUNE, type Note } from '../../src/audio/score.ts';

const SCALE: Record<number, number[]> = { 1: [0, 2, 4, 5, 7, 9, 11], 2: [0, 2, 4, 5, 7, 9, 11], 3: [0, 2, 3, 5, 7, 8, 11], 4: [0, 2, 4, 5, 7, 9, 11], 5: [0, 2, 4, 5, 7, 9, 11] };
const all = [1, 2, 3, 4, 5].flatMap((c) => [0, 1].map((pass) => [c, pass, arrange(c, pass)] as const));

it.each(all)('chapter %i, time %i: every note is in key, and the accompaniment fits its chord', (chapter, _, notes) => {
  for (const n of notes) {
    if (!n.slip) expect(SCALE[chapter], JSON.stringify(n)).toContain(n.midi % 12);
    if (!n.tune) expect(chordAt(chapter, Math.floor(n.at / 3)).map((m) => m % 12)).toContain(n.midi % 12);
    expect(n.at + 1e-6 >= 0 && n.at < BEATS && n.len > 0 && n.gain > 0).toBe(true);
  }
});
it('puts every slip right straight away', () => {
  const notes = arrange(2, 1), slips = notes.filter((n) => n.slip);
  expect(slips.length).toBeGreaterThan(0);
  for (const s of slips) expect(notes.some((n) => n.tune && !n.slip && n.midi === s.midi - 1 && n.at > s.at && n.at - s.at < 0.5)).toBe(true);
});
it('lands on chord notes at the start of each bar, so the tune never fights its harmony', () => {
  const strong = TUNE.filter(([at]) => at % 3 === 0), fits = strong.filter(([at, m]) => chordAt(1, at / 3).some((c) => c % 12 === m % 12));
  expect(fits.length / strong.length).toBeGreaterThan(0.85);
});
it('forgets the tune chapter by chapter, and gives it all back', () => {
  const kept = (c: number) => new Set(arrange(c, 0).filter((n) => n.tune && !n.slip).map((n) => n.at)).size;
  expect(kept(1)).toBe(TUNE.length);
  expect(kept(2)).toBeLessThan(kept(1));
  expect(kept(3)).toBeLessThan(kept(2));
  expect(kept(4)).toBeLessThan(kept(3));
  expect(kept(5)).toBe(TUNE.length);
  expect(returning().filter((n: Note) => n.tune)).toHaveLength(TUNE.length);
  expect(shade(3, 76)).toBe(75);
  expect(PACE[4]).toBeGreaterThan(PACE[1]!);
});
it('keeps the parade in key, and brings more in each time', () => {
  for (const n of [0, 1, 2, 3, 4].flatMap(parade)) { expect(SCALE[1]).toContain(n.midi % 12); expect(n.len > 0 && n.gain > 0).toBe(true); }
  for (let size = 1; size < 5; size++) expect(parade(size).length).toBeGreaterThan(parade(size - 1).length);
});
it('plays the whole tune in the last scene, and only comes home when they touch', () => {
  const notes = (name: string) => score(name).sort((a, b) => a.at - b.at), tune = TUNE.map(([, midi]) => midi % 12).join();
  const strong = (name: string, at: number) => notes(name).filter((n) => Math.abs(n.at - at) < 0.25 && n.who === 'violins').map((n) => n.midi % 12);
  // his question hangs over a G, and the tune has stopped one note short
  const asked = LAST.ASK - LAST.ROOM + 1, under = notes('looking').filter((n) => n.at < asked && n.at + n.len > asked && n.who !== 'timpani');
  expect(Math.min(...under.map((n) => n.midi)) % 12).toBe(7);
  expect(notes('looking').filter((n) => n.who === 'fiddle').at(-1)!.midi % 12).not.toBe(0);
  expect(strong('found', LAST.EVERY + 0.2 - LAST.TRUTH)).toContain(0);
  // the music box plays the tune to its last note, which has died away before the credits
  const home = LAST.HOME - LAST.MORNING, box = notes('mornings').filter((n) => n.who === 'glock' && n.at <= home + 0.05);
  expect(box.at(-1)!.at).toBeCloseTo(home, 1);
  expect(box.at(-1)!.midi % 12).toBe(0);
  expect(Math.max(...notes('mornings').map((n) => n.at + n.len))).toBeLessThan(LAST.END - LAST.MORNING + 0.5);
  // the credits end a step higher, exactly when the sign lights up
  expect(strong('parade', PARADE.MAKER)).toContain(2);
  const first = notes('parade').filter((n) => n.who === 'glock' && n.at >= PARADE.DAWN - 0.1 && n.at < PARADE.DAWN + (PARADE.YOU - PARADE.DAWN) / 3 - 0.1);
  expect(first.map((n) => n.midi % 12).join()).toBe(tune);
});
it('finishes one fade between visits before the next begins', () => {
  VISITS.forEach((v, i) => { if (i) expect(v.at - VISITS[i - 1]!.at).toBeGreaterThanOrEqual(VISITS[i - 1]!.fade - 1e-6); });
});
it('turns the calendar only forward, and into the right season', () => {
  const season = { sun: [5, 6, 7, 8], leaves: [9, 10, 11], snow: [12, 1, 2], rain: [3, 4] };
  for (const { date: [month, day], sky } of VISITS) { expect(season[sky], `${month} ${day}`).toContain(month); expect(day >= 1 && day <= 28).toBe(true); }
  // the first morning is the next day, and each one after that is less than a year later
  expect(VISITS[0]!.date).toEqual([TALK_DAY[0], TALK_DAY[1] + 1]);
  VISITS.forEach((v, i) => { if (i) expect(v.date).not.toEqual(VISITS[i - 1]!.date); });
  const years = VISITS.filter((v, i) => i && v.date[0] < VISITS[i - 1]!.date[0]).length;
  expect(years).toBe(2);
});
it('stops for the floor, the ducks and the glove, and is still on time for the music', () => {
  // from the first step to the title, and from "And you" on, he is exactly where the score expects him
  for (const w of [0, 0.5, 5, PARADE.DAWN, PARADE.DAWN + 4.5, PARADE.YOU + 0.3, PARADE.TOMAS, PARADE.WREN, PARADE.TENT, PARADE.HALT]) expect(walked(w)).toBeCloseTo(w * SPEED, 4);
  for (let w = 0; w < PARADE.HALT; w += 0.05) { const step = walked(w + 0.05) - walked(w); expect(step).toBeGreaterThanOrEqual(-1e-6); expect(step / 0.05).toBeLessThan(SPEED * 1.4); }
  for (const at of ['floor', 'ducks', 'glove'] as const) {
    const from = arrives(at), to = from + staysFor(at);
    expect(walked(to - 0.4) - walked(from + 0.4)).toBeLessThan(0.01);
    expect(walked(to + 1) - walked(to)).toBeGreaterThan(50);
  }
});
it('credits the music the way its licence asks', () => {
  const readme = readFileSync('README.md', 'utf8');
  expect(readme).toMatch(/"Home Was You" by Scott Buckley,? released under CC-BY 4\.0\. www\.scottbuckley\.com\.au/);
  expect(readme).toMatch(/VSCO 2/);
});
it('gives the still water the tune, but keeps the way home for the last scene', () => {
  const notes = score('water').sort((a, b) => a.at - b.at), near = (at: number) => notes.filter((n) => Math.abs(n.at - at) < 0.1);
  // the tune starts with the change, and everybody is there when he is the tall one
  expect(near(WATER.CHANGE).some((n) => n.who === 'violins' && n.midi === TUNE[0]![1])).toBe(true);
  const players = (from: number, to: number) => new Set(notes.filter((n) => n.at >= from && n.at < to).map((n) => n.who)).size;
  expect(players(WATER.TALL, WATER.BACK - 0.1)).toBeGreaterThan(players(0, WATER.CHANGE - 1.5) + 3);
  expect(players(WATER.BACK, WATER.END)).toBeLessThan(7);
  // it stops on a G, with the tune one step above home
  const last = notes.filter((n) => n.at + n.len > WATER.END - 0.1 && n.at < WATER.END);
  expect(Math.min(...last.map((n) => n.midi)) % 12).toBe(7);
  expect(notes.filter((n) => n.who === 'fiddle').at(-1)!.midi % 12).toBe(2);
});
