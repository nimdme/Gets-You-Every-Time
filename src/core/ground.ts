import { TILE, type ParsedRoom } from './room.ts';
import type { RoomDef } from './types.ts';

// What the ground looks like, for its dust, its sounds and how he stands on it. It goes only by what can be seen:
// it must never know which floor is a trick, or it would tell.
export type Ground = 'wood' | 'snow' | 'drum' | 'ride' | 'word';

// how deep the snow lies here, 0 to 1. x in tiles
export function snowAt(def: Pick<RoomDef, 'snowfall'>, x: number): number {
  const fall = def.snowfall, k = fall ? (x - fall[0]) / (fall[1] - fall[0]) : 0;
  return k <= 0.15 ? 0 : 0.35 + 0.65 * Math.min(1, k);
}
export function groundOf(def: RoomDef, on: string | null, x: number): Ground {
  if (on !== null) {
    if (def.looks?.[on]) return 'ride';
    if (def.words?.[on]) return 'word';
    if (def.drums?.some((d) => d.block === on)) return 'drum';
  }
  return def.snow || snowAt(def, x) > 0 ? 'snow' : 'wood';
}

interface Seen { id: string; x: number; y: number; w: number; h: number; solid: boolean; visible: boolean; ghost: boolean; dropping: boolean }
// Which side of him the ground ends on, as far as anybody can see: -1, 1, or 0 if it does not. In px, foot is where he stands.
// A floor that he would fall through counts as floor, and one that cannot be seen does not.
export function looksLikeEdge(def: RoomDef, room: Pick<ParsedRoom, 'solid' | 'rows' | 'cols'>, blocks: Seen[], on: string | null, x: number, foot: number): -1 | 0 | 1 {
  const filled = (px: number, py: number) => {
    const cx = Math.floor(px / TILE), cy = Math.floor(py / TILE);
    if (cx < 0 || cx >= room.cols || room.solid[cy]?.[cx]) return true;
    return blocks.some((b) => px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.h && !b.ghost && b.visible && !b.dropping
      && (b.solid || !!def.unreal?.includes(b.id)) && (b.id === on || !!def.snow || !def.unseen?.includes(b.id)));
  };
  // a step down is not an edge, and neither is a wall
  const open = (px: number) => [-20, -6, 6, 24, 44].every((dy) => !filled(px, foot + dy));
  return open(x + 5) ? 1 : open(x - 5) ? -1 : 0;
}
