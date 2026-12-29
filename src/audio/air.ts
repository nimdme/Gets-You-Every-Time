// The air of a place, under the music: crickets, people far off, wind, water. Worked out sample by sample, so there is
// nothing to download. Every layer has its own length, so together they do not repeat for a long time.
export type Layer = 'crickets' | 'crowd' | 'wind' | 'soft' | 'water' | 'air';
export const AIR_RATE = 16000;
const SECS: Record<Layer, number> = { crickets: 9.1, crowd: 13.7, wind: 15.3, soft: 14.1, water: 11.3, air: 12.7 };
// the end runs into the start over this many seconds
const SEAM = 1.5;

type Mix = Partial<Record<Layer, number>>;
const PLACES: Record<number, Mix> = {
  1: { crickets: 0.3, crowd: 0.5, air: 0.4 },
  2: { crowd: 0.42, crickets: 0.12 },
  3: { wind: 0.4, crowd: 0.2 },
  4: { soft: 0.45 },
  5: { air: 0.7 },
};
export function mixOf(room: { chapter: number; quiet?: boolean; water?: number }): Mix {
  const mix = room.quiet && room.chapter === 3 ? { wind: 0.55 } : PLACES[room.chapter]!;
  return room.water !== undefined && !room.quiet ? { ...mix, water: 0.32 } : mix;
}

const TAU = Math.PI * 2;
// two poles: a band around freq
function band(freq: number, wide: number) {
  let low = 0, mid = 0, was = 0, f = 0;
  const q = 1 / wide;
  return (x: number, at = freq) => { if (at !== was) { was = at; f = 2 * Math.sin((Math.PI * at) / AIR_RATE); } low += f * mid; mid += f * (x - low - q * mid); return mid; };
}
export function bake(layer: Layer): Float32Array<ArrayBuffer> {
  const work = baking(layer);
  for (;;) { const r = work.next(); if (r.done) return r.value; }
}
// ms of work at a time, however slow the machine is
const SLICE = 3;
let queue: Promise<unknown> = Promise.resolve();
// the same, a little at a time and one after another, so that no frame has to wait for it
export function bakeSlowly(layer: Layer): Promise<Float32Array<ArrayBuffer>> {
  const made = queue.then(async () => {
    const work = baking(layer);
    for (let until = performance.now() + SLICE; ;) {
      const r = work.next();
      if (r.done) return r.value;
      if (performance.now() > until) { await new Promise((next) => setTimeout(next, 12)); until = performance.now() + SLICE; }
    }
  });
  queue = made.catch(() => {});
  return made;
}
function* baking(layer: Layer): Generator<void, Float32Array<ArrayBuffer>> {
  let seed = layer.length * 7919 + layer.charCodeAt(1);
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), noise = () => random() * 2 - 1;
  const n = Math.round(SECS[layer] * AIR_RATE), seam = Math.round(SEAM * AIR_RATE), raw = new Float32Array(n + seam);
  const sound = LAYERS[layer](random, noise);
  for (let i = 0; i < raw.length; i++) { raw[i] = sound(i / AIR_RATE, i); if (i % 400 === 399) yield; }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.min(1, i / seam); out[i] = raw[i]! * Math.sqrt(k) + (k < 1 ? raw[n + i]! * Math.sqrt(1 - k) : 0); }
  let sum = 0;
  for (const v of out) sum += v * v;
  // all of them equally loud, so the numbers above mean something
  const gain = 0.05 / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) out[i] = Math.max(-0.4, Math.min(0.4, out[i]! * gain));
  return out;
}
const LAYERS: Record<Layer, (random: () => number, noise: () => number) => (t: number, i: number) => number> = {
  // three of them, each with its own note and its own patience
  crickets: (random) => {
    const all = [0, 1, 2].map((k) => ({ note: 4050 + k * 310, every: 0.62 + k * 0.23, off: random(), level: 1 - k * 0.3 }));
    return (t) => all.reduce((s, c) => { const at = (t + c.off) % c.every, pulse = at < 0.17 ? Math.max(0, Math.sin(at * TAU * 17.6)) * Math.sin((at / 0.17) * Math.PI) : 0; return s + Math.sin(t * TAU * c.note) * pulse * c.level; }, 0);
  },
  // voices too far away to make out a word
  crowd: (random, noise) => {
    const folk = Array.from({ length: 9 }, (_, k) => ({ f: band(240 + k * 95, 3), at: 0, to: 0, next: random() * AIR_RATE * 0.3, pitch: 0 }));
    return (_, i) => folk.reduce((s, v) => {
      if (i >= v.next) { v.to = random() < 0.38 ? 0 : 0.3 + random() * 0.7; v.pitch = 0.85 + random() * 0.35; v.next = i + AIR_RATE * (0.09 + random() * 0.24); }
      v.at += (v.to - v.at) * 0.0011;
      return s + v.f(noise()) * v.at;
    }, 0);
  },
  wind: (_, noise) => { const a = band(420, 1.6), b = band(900, 3); let k = 0; return (t, i) => { if (i % 64 === 0) k = 0.55 + 0.3 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3 + 1); return a(noise(), 260 + 330 * k) * k + b(noise(), 700 + 500 * k) * k * k * 0.15; }; },
  // the same behind falling snow
  soft: (_, noise) => { const a = band(210, 1.1); let last = 0, k = 0; return (t, i) => { if (i % 64 === 0) k = 0.7 + 0.3 * Math.sin(t * 0.7); last += (a(noise(), 130 + 130 * k) * k - last) * 0.2; return last; }; },
  water: (_, noise) => { const a = band(520, 1.8), b = band(1500, 2.5); return (t) => { const lap = Math.max(0, Math.sin(t * 2.1 + Math.sin(t * 0.7) * 1.4)) ** 3, back = Math.max(0, Math.sin(t * 1.3 + 2)) ** 4; return a(noise()) * (0.15 + lap) + b(noise()) * 0.3 * back; }; },
  air: (_, noise) => { const a = band(300, 0.8); return (t) => a(noise()) * (0.8 + 0.2 * Math.sin(t * 0.6)); },
};
