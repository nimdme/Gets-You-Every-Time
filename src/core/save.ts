export interface Settings { slow: boolean; reducedMotion: boolean; shake: boolean; buzz: boolean; net: boolean; music: number; sound: number }
export interface Save {
  version: 3;
  room: number;
  attempt: number;
  lanterns: { x: number; y: number }[];
  bench: number;
  // don't show this before the ending
  falls: number;
  chapterDone: number;
  finished: boolean;
  // every line so far, and the room it was first said in
  heard: [line: string, room: number][];
  // knows how to float
  floated: boolean;
  settings: Settings;
}
// the old name of the game. Leave it, or everyone loses their save
const KEY = 'visiting-hours';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const freshSave = (settings?: Settings, finished = false): Save => ({
  version: 3, room: 0, attempt: 0, lanterns: [], bench: -1, falls: 0, chapterDone: 0, finished, heard: [], floated: false,
  settings: settings ?? { slow: false, reducedMotion: false, shake: true, buzz: true, net: false, music: 0.6, sound: 0.8 },
});

// version 1 had 25 rooms. Three came in later, so everything after them moves along
const older = (room: number) => room + Number(room >= 4) + Number(room >= 9) + Number(room >= 18);
// version 2 had 28, without "By heart"
const old = (room: number) => room + Number(room >= 10);
const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);
const level = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);

export function loadSave(store: Store, rooms: number): Save {
  const base = freshSave();
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? 'null');
    if (![1, 2, 3].includes(raw?.version)) return base;
    const now = raw.version === 1 ? (room: number) => old(older(room)) : raw.version === 2 ? old : (room: number) => room;
    const s = raw.settings ?? {};
    return {
      version: 3, room: Math.min(now(count(raw.room)), rooms - 1), attempt: count(raw.attempt),
      lanterns: (Array.isArray(raw.lanterns) ? raw.lanterns : []).filter((l: any) => Number.isFinite(l?.x) && Number.isFinite(l?.y)).slice(-3),
      bench: Number.isInteger(raw.bench) ? raw.bench : -1,
      falls: count(raw.falls), chapterDone: count(raw.chapterDone), finished: flag(raw.finished, false),
      heard: (Array.isArray(raw.heard) ? raw.heard : []).filter((h: any) => typeof h?.[0] === 'string' && Number.isInteger(h[1]) && h[1] >= 0).map((h: any) => [h[0], now(h[1])]).filter((h: any) => h[1] < rooms).slice(0, 400), floated: flag(raw.floated, false),
      settings: {
        slow: flag(s.slow, false), reducedMotion: flag(s.reducedMotion, false), shake: flag(s.shake, true), buzz: flag(s.buzz, true), net: flag(s.net, false),
        music: level(s.music, 0.6), sound: level(s.sound, 0.8),
      },
    };
  } catch { return base; }
}

export function writeSave(store: Store, save: Save): void {
  try { store.setItem(KEY, JSON.stringify(save)); } catch { /* private browsing, just carry on */ }
}
