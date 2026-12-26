import type { RoomDef } from './types.ts';

export const TILE = 30;
export const COLS = 32;
export const ROWS = 18;

export interface BlockShape { id: string; x: number; y: number; w: number; h: number }
export interface ParsedRoom {
  cols: number;
  rows: number;
  solid: boolean[][];
  blocks: BlockShape[];
  start: { x: number; y: number };
  balloon: { x: number; y: number };
}

// puts screens side by side, lined up at the bottom
export function screens(...parts: string[][]): string[] {
  const rows = Math.max(...parts.map((p) => p.length));
  return Array.from({ length: rows }, (_, y) => parts.map((p) => {
    const line = p[y - rows + p.length] ?? '';
    if (line.length > COLS) throw new Error(`"${line}" is ${line.length} tiles wide`);
    return line.padEnd(COLS, '.');
  }).join(''));
}

// pieces are [left, top, width, tile, height = 1]
export function build(cols: number, rows: number, pieces: [x: number, y: number, w: number, tile: string, h?: number][]): string[] {
  const grid = Array.from({ length: rows }, () => Array<string>(cols).fill('.'));
  for (const [x, y, w, tile, h = 1] of pieces) for (let j = y; j < Math.min(rows, y + h); j++) for (let i = x; i < x + w; i++) {
    if (i >= cols || (grid[j]![i] !== '.' && grid[j]![i] !== tile)) throw new Error(`Piece "${tile}" at ${x},${y} overlaps or leaves the map`);
    grid[j]![i] = tile;
  }
  return grid.map((r) => r.join(''));
}

export function parseRoom(def: RoomDef): ParsedRoom {
  const rows = def.height ?? ROWS;
  const fail = (why: string): never => { throw new Error(`Room ${def.id}: ${why}`); };
  if (def.map.length > rows) fail(`map has more than ${rows} rows`);
  const cols = Math.ceil(Math.max(COLS, ...def.map.map((l) => l.length)) / COLS) * COLS;
  const lines = [...Array<string>(rows - def.map.length).fill(''), ...def.map].map((line) => line.padEnd(cols, '.'));
  const cells = new Map<string, { x: number; y: number }[]>();
  const starts: { x: number; y: number }[] = [];
  const balloons: { x: number; y: number }[] = [];
  const solid = lines.map((line, y) => [...line].map((c, x) => {
    if (c === 'P') starts.push({ x, y });
    else if (c === 'B') balloons.push({ x, y });
    else if (/[a-z]/.test(c)) cells.set(c, [...(cells.get(c) ?? []), { x, y }]);
    else if (c !== '#' && c !== '.') fail(`unknown tile "${c}" at ${x},${y}`);
    return c === '#';
  }));
  if (starts.length !== 1) fail('needs exactly one P');
  if (balloons.length !== 1) fail('needs exactly one B');
  const blocks = [...cells].map(([id, list]) => {
    const xs = list.map((c) => c.x), ys = list.map((c) => c.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    const w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1;
    if (w * h !== list.length) fail(`block "${id}" is not a rectangle`);
    return { id, x, y, w, h };
  });

  const known = new Set([...blocks.map((b) => b.id), ...(def.props ?? []).map((p) => p.id)]);
  const signs = new Set((def.signs ?? []).map((s) => s.id));
  const need = (id: string) => { if (!known.has(id)) fail(`unknown block "${id}"`); };
  def.hidden?.forEach(need);
  for (const d of def.drums ?? []) { need(d.block); if (blocks.find((b) => b.id === d.block)?.w !== 3) fail(`drum "${d.block}" is not three tiles wide`); }
  // the coat may only change where he is walking
  for (const edge of (def.insideOut ?? []).flat()) if (edge > 0 && edge < cols && !solid.some((row, y) => [-3, -2, -1, 0, 1, 2].every((d) => row[edge + d] && !solid[y - 1]?.[edge + d]))) fail(`the coat changes at ${edge}, where there is no floor`);
  def.loops?.forEach((l) => need(l.block));
  Object.keys(def.looks ?? {}).forEach(need);
  for (const id of [...(def.orbits ?? []).map((o) => o.block), ...Object.keys(def.words ?? {}), ...(def.belts ?? []).flatMap((b) => b.blocks), ...(def.blinks ?? []).map((b) => b.block), ...(def.unseen ?? []), ...(def.unreal ?? [])]) need(id);
  for (const b of [...(def.benches ?? []), ...(def.pictures ?? []), ...(def.scenery ?? [])]) if (!solid[b.y + 1]?.[b.x]) fail(`bench, picture or scenery at ${b.x},${b.y} is not on solid ground`);
  const risks = new Set((def.hazards ?? []).map((h) => h.id));
  if (risks.size !== (def.hazards ?? []).length) fail('two hazards share a name');
  if (def.companion && risks.size) fail('nothing may hurt him while they are together');
  for (const h of def.hazards ?? []) if (h.look !== 'nails' && !h.waits && !(h.every && h.every >= h.secs)) fail(`hazard "${h.id}" never starts`);
  for (const trap of def.traps) {
    if ('landOn' in trap.when) need(trap.when.landOn);
    for (const a of trap.actions) {
      if ('block' in a) need(a.block);
      if (a.do === 'strike' && !risks.has(a.hazard)) fail(`unknown hazard "${a.hazard}"`);
      if (a.do === 'sign' && !signs.has(a.sign)) fail(`unknown sign "${a.sign}"`);
    }
  }
  return { cols, rows, solid, blocks, start: starts[0]!, balloon: balloons[0]! };
}
