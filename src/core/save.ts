export interface Settings { slow: boolean; reducedMotion: boolean; shake: boolean; buzz: boolean; net: boolean; music: number; sound: number }
export interface Save {
  version: 1;
  room: number;
  /** Falls in the current room. Rooms can change as this rises. */
  attempt: number;
  /** Lights left by recent falls in this room, and the last bench reached. */
  lanterns: { x: number; y: number }[];
  bench: number;
  /** Every fall in this playthrough. The game must not show this before the ending. */
  falls: number;
  chapterDone: number;
  /** The story has been seen to its end. From then on, captions show who is speaking. */
  finished: boolean;
  settings: Settings;
}
/** The game's first name. Changing it would lose everybody's place. */
const KEY = 'visiting-hours';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const freshSave = (settings?: Settings, finished = false): Save => ({
  version: 1, room: 0, attempt: 0, lanterns: [], bench: -1, falls: 0, chapterDone: 0, finished,
  settings: settings ?? { slow: false, reducedMotion: false, shake: true, buzz: true, net: false, music: 0.6, sound: 0.8 },
});

const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);
const level = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);

export function loadSave(store: Store, rooms: number): Save {
  const base = freshSave();
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? 'null');
    if (raw?.version !== 1) return base;
    const s = raw.settings ?? {};
    return {
      version: 1, room: Math.min(count(raw.room), rooms - 1), attempt: count(raw.attempt),
      lanterns: (Array.isArray(raw.lanterns) ? raw.lanterns : []).filter((l: any) => Number.isFinite(l?.x) && Number.isFinite(l?.y)).slice(-3),
      bench: Number.isInteger(raw.bench) ? raw.bench : -1,
      falls: count(raw.falls), chapterDone: count(raw.chapterDone), finished: flag(raw.finished, false),
      settings: {
        slow: flag(s.slow, false), reducedMotion: flag(s.reducedMotion, false), shake: flag(s.shake, true), buzz: flag(s.buzz, true), net: flag(s.net, false),
        music: level(s.music, 0.6), sound: level(s.sound, 0.8),
      },
    };
  } catch { return base; }
}

export function writeSave(store: Store, save: Save): void {
  try { store.setItem(KEY, JSON.stringify(save)); } catch { /* Private browsing: play on without saving. */ }
}
