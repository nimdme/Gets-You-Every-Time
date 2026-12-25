import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { arrange, BEATS, chordAt, LAST, PACE, parade, returning, shade, TUNE, type Note } from '../../src/audio/score.ts';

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
it('keeps the last scene and the parade in key, and finishes the tune only when they touch', () => {
  for (const n of [...Object.values(LAST).flatMap((l) => l.notes), ...[0, 1, 2, 3, 4].flatMap(parade)]) { expect(SCALE[1]).toContain(n.midi % 12); expect(n.len > 0 && n.gain > 0).toBe(true); }
  const last = (name: keyof typeof LAST) => LAST[name].notes.filter((n) => n.tune).sort((a, b) => a.at - b.at).at(-1)!.midi % 12;
  for (const name of ['promise', 'his'] as const) expect(last(name), name).not.toBe(0);
  for (const name of ['truth', 'wrens'] as const) expect(last(name), name).toBe(0);
  for (let size = 1; size < 5; size++) expect(parade(size).length).toBeGreaterThan(parade(size - 1).length);
});
it('credits the song exactly as its licence asks', () => {
  const words = /by Scott Buckley,? released under CC-BY 4\.0(\\n|\. )www\.scottbuckley\.com\.au/;
  for (const file of ['src/scenes/Credits.ts', 'README.md']) { expect(readFileSync(file, 'utf8')).toMatch(words); expect(readFileSync(file, 'utf8')).toMatch(/"Home Was You"/); }
});
