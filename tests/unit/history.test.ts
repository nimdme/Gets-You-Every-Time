import { expect, it } from 'vitest';
import { harmOf, historyOf, HOLDS, NOTES, OWN, SCRAPS, TWICE, WRONG } from '../../src/content/history.ts';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { LINES, type LineId } from '../../src/content/story.ts';

const at = (id: string) => ROOMS.findIndex((r) => r.id === id);
const room = ROOMS.length - 1, ids = Object.keys(LINES).filter((id) => !id.startsWith('end.')) as LineId[];
const step = (id: LineId, now: number, said = 0) => harmOf(id, said, now, ROOMS[said]!.chapter === ROOMS[now]!.chapter)?.step ?? 0;
it('is whole in the first chapter, loses more in every chapter, and never gets better', () => {
  const lost = ['every-trick', 'wrong-balloons', 'nobody', 'lost', 'last-step'].map(at).map((now) => ids.filter((id) => step(id, now)).length / ids.length), empty = ['wrong-balloons', 'nobody', 'lost', 'last-step'].map(at).map((now) => ids.filter((id) => step(id, now) === 3).length);
  expect(lost[0]).toBe(0);
  for (let i = 1; i < lost.length; i++) expect(lost[i]).toBeGreaterThan(lost[i - 1]!);
  for (let i = 1; i < empty.length; i++) expect(empty[i]).toBeGreaterThanOrEqual(empty[i - 1]!);
  expect(lost[1]).toBeLessThan(0.6);
  expect(lost.at(-1)).toBeGreaterThan(0.85);
  for (const id of ids) for (let now = 1; now <= room; now++) expect(step(id, now), `${id} in room ${now}`).toBeGreaterThanOrEqual(step(id, now - 1));
  // all kinds turn up
  const kinds = new Set(ids.map((id) => harmOf(id, 0, at('one-more-ride'), false)).map((h) => (!h ? 'whole' : h.step === 1 ? h.parts.find((p) => p.lost)!.lost : h.step === 2 ? (h.note ? 'note' : 'scribbled out') : 'empty')));
  expect([...kinds].sort()).toEqual(['empty', 'hole', 'note', 'scribble', 'scribbled out', 'whole']);
});
it('gives nothing away before the still water', () => {
  const water = at('who-is-that'), lost = (now: number, from: number) => ids.filter((id) => step(id, now) >= from).length / ids.length;
  expect(lost(at('wrong-balloons'), 2)).toBe(0);
  expect(lost(at('nobody'), 3)).toBe(0);
  expect(lost(at('nobody'), 1)).toBeLessThan(0.5);
  expect(lost(water, 3)).toBeLessThan(0.2);
  expect(lost(water + 1, 3)).toBeGreaterThan(lost(water, 3) + 0.2);
  for (const s of SCRAPS) if (/kettle|ask their name|good|lost/i.test(s.text)) expect(at(s.room), s.text).toBeGreaterThanOrEqual(water);
});
it('keeps what was said in this room, and the lines that hold', () => {
  for (const id of ids) expect(step(id, room, room)).toBe(0);
  for (const id of HOLDS) expect(step(id as LineId, room)).toBe(0);
});
it('breaks lines without changing what they say', () => {
  for (const id of ids) for (let now = at('again'); now <= room; now++) {
    const h = harmOf(id, 0, now, false);
    if (h?.step === 1) { expect(h.parts.map((p) => p.text).join('')).toBe(LINES[id].text); expect(h.parts.some((p) => p.lost && p.text)).toBe(true); }
  }
  for (const [id, [word]] of Object.entries(WRONG)) expect(LINES[id as LineId].text.split(word)).toHaveLength(2);
});
it('is whole again after the ending', () => {
  expect(historyOf(ids.map((id) => [id, 0] as const), ROOMS, 0, true).some((e) => e.kind === 'line' && e.harm)).toBe(false);
});
it('writes notes that give nothing away', () => {
  for (const n of [...NOTES, ...Object.values(OWN)]) expect(n).not.toMatch(/tomas|wren|dementia|\b(he|him|his|she|her)\b/i);
});
it('writes one line down twice', () => {
  expect(historyOf([[TWICE, at('again')]], ROOMS, at('ducks'), false).filter((e) => e.kind === 'line')).toHaveLength(2);
});
it('keeps the notes unsigned, and shows each one only after its room', () => {
  for (const s of SCRAPS) {
    expect(at(s.room), s.room).toBeGreaterThan(-1);
    expect(s.text).not.toMatch(/tomas|wren|dementia|\b(he|him|his|she|her)\b/i);
    expect(s.first && s.second).toBeTruthy();
    const all = ROOMS.map((_, r): [string, number] => ['horses', r]), has = (room: number) => historyOf(all, ROOMS, room, false).some((e) => e.kind === 'scrap' && e.text === s.text);
    expect(has(at(s.room))).toBe(false);
    if (ROOMS[at(s.room) + 1]) expect(has(at(s.room) + 1)).toBe(true);
  }
});
it('remembers the drums the new way round, once they have turned over', () => {
  const said = at('drums'), read = (room: number) => { const h = harmOf('drum.start', said, room, false); return h?.step === 1 ? h.parts.map((p) => p.as ?? p.text).join('') : LINES['drum.start'].text; };
  expect(read(at('wrong-drums'))).toMatch(/^Stripes throw you, stars hold you/);
  expect(read(at('wrong-balloons'))).toMatch(/^Stars throw you, stripes hold you/);
});
