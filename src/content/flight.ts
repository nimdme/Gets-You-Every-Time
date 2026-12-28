import { parseRoom, TILE } from '../core/room.ts';
import type { Point, RoomDef } from '../core/types.ts';
import { KEEP, type LineId } from './story.ts';

// When a room is skipped, the balloon carries him through it, and what is said there is told on the way.
// drops: these floors give way as he passes over them
export interface Stop { line: LineId; x: number; y: number; drops?: string[] }

// These tell you what to do with your feet, so they make no sense in the air
const ON_FOOT: ReadonlySet<string> = new Set<LineId>(['step.floor', 'gap.kind', 'coat', 'wheel.down', 'heart.pick', 'bench', 'balloon.near']);
// Nobody may miss the first joke of the game, because the last scene comes back to it
const JOKE = { room: 'first-step', line: 'step.fall' as LineId, drops: ['a', 'b', 'c', 'd'] };
// how high his feet are above the ground
const HIGH = 74;

// The way through, in px, for his feet. Wide rooms follow the ground, tall ones go from place to place
export function wayOf(def: RoomDef, stops: Stop[], from: Point): Point[] {
  const { solid, blocks, balloon, rows, cols } = parseRoom(def), end = { x: balloon.x * TILE + 9, y: (balloon.y + 2) * TILE };
  if (cols <= 32) return [from, ...stops, end];
  const ground = (x: number) => {
    let y = rows;
    while (y > 0 && solid[y - 1]![x]) y--;
    for (const b of blocks) if (x >= b.x && x < b.x + b.w && b.y > 4) y = Math.min(y, b.y);
    return y < rows ? y : null;
  };
  const first = Math.round(from.x / TILE), last = Math.round(end.x / TILE), way: Point[] = [from];
  for (let x = first + 5; x < last - 3; x += 3) {
    const under = Array.from({ length: 9 }, (_, i) => ground(Math.max(0, Math.min(cols - 1, x + i - 4)))).filter((y) => y !== null);
    way.push({ x: x * TILE, y: under.length ? Math.max(90, Math.min(...under) * TILE - HIGH) : way.at(-1)!.y });
  }
  return [...way, end];
}

export function stopsOf(def: RoomDef, from: Point, told: ReadonlySet<string>): Stop[] {
  const { blocks, balloon } = parseRoom(def), tall = Math.max(...def.map.map((l) => l.length)) <= 32, out: Stop[] = [];
  const add = (stop: Stop) => { if (!told.has(stop.line) && !out.some((s) => s.line === stop.line)) out.push(stop); };
  const [opening] = Object.entries(def.opening ?? {}).filter(([n, line]) => n === '0' || KEEP.has(line)).map(([, line]) => line as LineId);
  if (opening) add({ line: opening, ...from });
  const top = (id: string): Point => { const b = blocks.find((q) => q.id === id)!; return { x: (b.x + b.w / 2) * TILE, y: b.y * TILE - HIGH }; };
  const places: Stop[] = [];
  if (def.id === JOKE.room) places.push({ line: JOKE.line, ...top(JOKE.drops[0]!), drops: JOKE.drops });
  for (const { when, actions } of def.traps) for (const a of actions) {
    if (a.do !== 'say' && a.do !== 'focus') continue;
    const line = a.line as LineId, warns = line.startsWith('meet.') || actions.some((b) => b.do === 'strike');
    if (!KEEP.has(line) && (warns || ON_FOOT.has(line))) continue;
    if ('enter' in when) { const { x, y, w, h } = when.enter; places.push({ line, x: (x + w / 2) * TILE, y: (y + h) * TILE - HIGH }); }
    else if ('landOn' in when) places.push({ line, ...top(when.landOn) });
    else places.push({ line, ...from });
  }
  // What he has passed already is told first, where he is now
  const end = { x: balloon.x * TILE, y: balloon.y * TILE }, along = (p: Point) => (tall ? (from.y - p.y) * Math.sign(from.y - end.y || 1) : p.x - from.x);
  places.sort((a, b) => along(a) - along(b));
  // beside a drawing, not in front of it
  for (const p of places) for (const q of def.pictures ?? []) if (Math.abs(p.x - q.x * TILE) < 150 && Math.abs(p.y - q.y * TILE) < 150) p.x = Math.max(from.x, (q.x + 0.5) * TILE - 135);
  for (const p of places) add(along(p) < 0 ? { ...p, ...from } : p);
  return out;
}
