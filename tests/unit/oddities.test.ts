import { expect, it } from 'vitest';
import { HOME, ODDITIES } from '../../src/content/oddities.ts';
import { ROOMS } from '../../src/content/rooms/index.ts';
import { parseRoom } from '../../src/core/room.ts';

const ids = Object.keys(ODDITIES);
it('belongs to real rooms', () => { for (const id of ids) expect(ROOMS.map((r) => r.id)).toContain(id); });
it('loses more and more until Chapter 4, and gives it all back in Chapter 5', () => {
  const cabs = ROOMS.filter((r) => r.chapter < 5).map((r) => ODDITIES[r.id]?.cabs ?? 0);
  expect(cabs).toEqual([...cabs].sort((a, b) => a - b));
  expect(cabs[0]).toBe(0);
  expect(cabs.at(-1)).toBe(12);
  for (const r of ROOMS.filter((q) => q.chapter === 5)) expect(ODDITIES[r.id]).toBeUndefined();
});
it('stands things on honest ground, clear of everything the player needs', () => {
  for (const id of ids) {
    const def = ROOMS.find((r) => r.id === id)!, room = parseRoom(def);
    for (const [x, y] of ODDITIES[id]!.things ?? []) {
      const where = `${id} ${x},${y}`;
      expect(room.solid[y + 1]![x], where).toBe(true);
      expect(room.solid[y]![x], where).toBeFalsy();
      const near = [room.start, room.balloon, ...(def.benches ?? []), ...(def.pictures ?? []), ...(def.signs ?? [])].filter((o) => Math.abs(o.x - x) < 2 && Math.abs(o.y - y) < 3);
      expect(near, where).toEqual([]);
    }
  }
});
it('brings every stray thing home in the ending', () => {
  const strays = new Set(Object.values(ODDITIES).flatMap((o) => [...Object.values(o.bulbs ?? {}), ...Object.values(o.cabins ?? {}), ...(o.things ?? []).flatMap(([, , ...items]) => items)]));
  // These three are painted into the room itself.
  for (const item of strays) if (!['clock', 'cup', 'chair'].includes(item)) expect(HOME, item).toHaveProperty(item);
});
it('shows the watch before it is said to be missing', () => {
  const first = ROOMS.findIndex((r) => ODDITIES[r.id]?.things?.some((t) => t.includes('toaster')));
  expect(first).toBeLessThan(ROOMS.findIndex((r) => Object.values(r.opening ?? {}).includes('watch.start')));
});
