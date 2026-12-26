// A small orchestra. It plays notes with real recordings and mixes them down.
// The recordings are VSCO 2 Community Edition, which is CC0: https://github.com/sgossner/VSCO-2-CE
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

export const RATE = 44100;
const REPO = 'sgossner/VSCO-2-CE';
type Stereo = [Float32Array, Float32Array];
interface Sample { midi: number; cents: number; layer: number; data: Stereo; rate: number }
// oct: these recordings count octaves from a different C. attack and release in seconds
interface Player { files: RegExp; oct?: number; layers?: string[]; plucked?: boolean; attack?: number; release?: number; pan: number; level: number; wet: number; plain?: boolean }
export const PLAYERS = {
  violins: { files: /^Strings__Violin Section__susVib__.*_v[12]\./, oct: 1, layers: ['_v1', '_v2'], attack: 0.14, release: 0.42, pan: -0.42, level: 1, wet: 0.42 },
  violas: { files: /^Strings__Viola Section__susvib__.*_v[12]_1/, oct: 1, layers: ['_v1', '_v2'], attack: 0.16, release: 0.45, pan: 0.16, level: 0.85, wet: 0.42 },
  cellos: { files: /^Strings__Cello Section__susvib__.*_v[13]_1/, oct: 1, layers: ['_v1', '_v3'], attack: 0.14, release: 0.45, pan: 0.38, level: 1, wet: 0.36 },
  bass: { files: /^Strings__Solo Contrabass__SusVib__.*_v1/, oct: 1, attack: 0.12, release: 0.4, pan: 0.5, level: 0.8, wet: 0.25 },
  fiddle: { files: /^Strings__Solo Violin__Arco Vib__.*_p\./, attack: 0.09, release: 0.35, pan: -0.16, level: 0.8, wet: 0.45 },
  harp: { files: /^Strings__Harp__/, plucked: true, release: 1.6, pan: -0.5, level: 0.8, wet: 0.4 },
  piano: { files: /^Keys__Upright Nr1__.*_(pp|mf)_/, layers: ['_pp', '_mf'], plucked: true, release: 0.5, pan: -0.06, level: 1.1, wet: 0.24 },
  glock: { files: /^Percussion__Glock__glock_medium/, oct: 1, plucked: true, release: 2.5, pan: 0.3, level: 0.5, wet: 0.5 },
  horn: { files: /^Brass__F Horn__sus__.*_v[12]_1/, oct: 1, layers: ['_v1', '_v2'], attack: 0.07, release: 0.3, pan: -0.28, level: 0.8, wet: 0.5 },
  flute: { files: /^Woodwinds__Flute__susvib__.*_v1_1/, oct: 1, attack: 0.05, release: 0.2, pan: -0.1, level: 0.7, wet: 0.4 },
  clarinet: { files: /^Woodwinds__Clarinet__susLong__.*_v1/, oct: 1, attack: 0.04, release: 0.16, pan: 0.12, level: 0.7, wet: 0.35 },
  tuba: { files: /^Brass__Tuba__stac__.*_v1_rr[12]_/, oct: 1, plucked: true, release: 0.2, pan: 0.32, level: 0.7, wet: 0.25 },
  pizzLow: { files: /^Strings__Cello Section__pizzT__.*_v2/, oct: 1, plucked: true, release: 0.5, pan: 0.36, level: 0.9, wet: 0.3 },
  pizzMid: { files: /^Strings__Viola Section__pizz__.*_v2/, oct: 1, plucked: true, release: 0.4, pan: 0.14, level: 0.75, wet: 0.32 },
  pizzHigh: { files: /^Strings__Violin Section__Pizz__.*_v2/, oct: 1, plucked: true, release: 0.4, pan: -0.36, level: 0.7, wet: 0.32 },
  timpani: { files: /^Percussion__Timpani__Timpani\d_Hit_v[13]_rr1/, plucked: true, layers: ['_v1', '_v3'], release: 1.4, pan: 0.1, level: 0.8, wet: 0.4 },
  roll: { files: /^Percussion__Timpani__Rolls__.*_v3/, attack: 0.3, release: 0.5, pan: 0.1, level: 0.7, wet: 0.4 },
  swell: { files: /softmall_roll2_cresc|softmall_roll5_long_p/, plain: true, release: 0.6, pan: -0.2, level: 0.6, wet: 0.4 },
  splash: { files: /susp_hit_softmall_mp/, plain: true, plucked: true, release: 2.5, pan: -0.2, level: 0.6, wet: 0.4 },
  triangle: { files: /triangle1_hit_(mp|pp)\./, plain: true, plucked: true, release: 1.5, pan: 0.45, level: 0.25, wet: 0.4 },
} satisfies Record<string, Player>;
export type Who = keyof typeof PLAYERS;
// vel 0 to 1. to: how loud it is at the end of the note, compared to the start
export interface Note { who: Who; at: number; len: number; midi: number; vel: number; to?: number }

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export async function fetchSamples(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  // written when everything has arrived, so later runs need no network
  const done = `${folder}/.complete`;
  if (existsSync(done)) return;
  const all = Object.values(PLAYERS) as Player[];
  const tree = (await (await fetch(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`)).json()) as { tree: { path: string }[] };
  const want = tree.tree.map((f) => f.path).filter((p) => p.endsWith('.wav') && all.some((q) => q.files.test(p.replaceAll('/', '__')))).filter((p) => !existsSync(`${folder}/${p.replaceAll('/', '__')}`));
  if (want.length) console.log(`fetching ${want.length} recordings, this takes a few minutes`);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let p = want.pop(); p; p = want.pop()) {
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/master/${p.split('/').map(encodeURIComponent).join('/')}`);
      if (!r.ok) throw new Error(`${p}: ${r.status}`);
      writeFileSync(`${folder}/${p.replaceAll('/', '__')}`, Buffer.from(await r.arrayBuffer()));
    }
  }));
  writeFileSync(done, '');
}

function readWav(file: string): { data: Stereo; rate: number } {
  const b = readFileSync(file);
  let channels = 1, bits = 16, rate = RATE, float = false, from = 0, size = 0;
  for (let i = 12; i + 8 <= b.length;) {
    const id = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4);
    if (id === 'fmt ') { float = b.readUInt16LE(i + 8) === 3; channels = b.readUInt16LE(i + 10); rate = b.readUInt32LE(i + 12); bits = b.readUInt16LE(i + 22); }
    if (id === 'data') { from = i + 8; size = Math.min(n, b.length - from); }
    i += 8 + n + (n % 2);
  }
  const bytes = bits / 8, frames = Math.floor(size / (bytes * channels));
  const at = (o: number) => (float ? b.readFloatLE(o) : bits === 24 ? b.readIntLE(o, 3) / 8388608 : bits === 32 ? b.readInt32LE(o) / 2147483648 : b.readInt16LE(o) / 32768);
  const l = new Float32Array(frames), r = channels > 1 ? new Float32Array(frames) : l;
  for (let i = 0; i < frames; i++) { l[i] = at(from + i * bytes * channels); if (channels > 1) r[i] = at(from + (i * channels + 1) * bytes); }
  return { data: [l, r], rate };
}
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// How many cents off the recording is, by finding the best repeat near the length it should have.
function offBy(x: Float32Array, rate: number, midi: number): { cents: number; fit: number } {
  const T = rate / hz(midi), from = Math.floor(rate * 0.35), n = Math.min(8192, x.length - from - Math.ceil(T * 9));
  if (n < 2048) return { cents: 0, fit: 0 };
  // many periods at once, so a high note is measured as well as a low one
  const m = Math.max(1, Math.min(8, Math.floor(1500 / T)));
  let best = -1, at = T * m;
  for (let lag = T * m * 0.965; lag <= T * m * 1.035; lag += Math.max(0.05, T * m * 0.0006)) {
    let xy = 0, xx = 0, yy = 0; const k = Math.floor(lag), f = lag - k;
    for (let i = 0; i < n; i += 2) { const a = x[from + i]!, c = x[from + i + k]! * (1 - f) + x[from + i + k + 1]! * f; xy += a * c; xx += a * a; yy += c * c; }
    const fit = xy / Math.sqrt(xx * yy + 1e-12);
    if (fit > best) { best = fit; at = lag; }
  }
  return { cents: 1200 * Math.log2((T * m) / at), fit: best };
}

export class Orchestra {
  private kits = new Map<Who, Sample[]>();
  private folder: string;
  private names: string[];
  constructor(folder: string) { this.folder = folder; this.names = readdirSync(folder); }

  kit(who: Who): Sample[] {
    const have = this.kits.get(who);
    if (have) return have;
    const p: Player = PLAYERS[who], out: Sample[] = [];
    for (const name of this.names.filter((n) => p.files.test(n))) {
      const { data, rate } = readWav(`${this.folder}/${name}`), last = name.split('__').at(-1)!;
      let midi = 60;
      if (!p.plain && who !== 'timpani' && who !== 'roll') {
        const m = /_([A-G])(#?)(\d)(?:_|\.)/.exec(last);
        if (!m) continue;
        midi = NAMES[m[1]!]! + (m[2] ? 1 : 0) + 12 * (Number(m[3]) + 1 + (p.oct ?? 0));
      }
      // cut the silence before the note
      let peak = 0;
      for (const v of data[0]) peak = Math.max(peak, Math.abs(v));
      let start = 0;
      while (start < data[0].length && Math.max(Math.abs(data[0][start]!), Math.abs(data[1][start]!)) < peak * (p.plucked ? 0.04 : 0.03)) start++;
      start = Math.max(0, start - Math.floor(rate * 0.004));
      // same loudness for every note
      let sum = 0; const n = Math.min(data[0].length - start, Math.floor(rate * (p.plucked ? 0.35 : 1.6)));
      for (let i = 0; i < n; i++) sum += data[0][start + i]! ** 2 + data[1][start + i]! ** 2;
      const gain = 0.1 / Math.sqrt(sum / (2 * n) + 1e-9);
      const cut = data.map((d) => { const c = d.slice(start); for (let i = 0; i < c.length; i++) c[i]! *= gain; return c; }) as Stereo;
      if (who === 'timpani' || who === 'roll') midi = drum(cut[0], rate);
      const { cents, fit } = p.plain || who === 'timpani' || who === 'roll' ? { cents: 0, fit: 1 } : offBy(cut[0], rate, midi);
      out.push({ midi, cents: fit > 0.7 ? cents : 0, layer: Math.max(0, p.layers?.findIndex((l) => last.includes(l)) ?? 0), data: cut, rate });
    }
    if (!out.length) throw new Error(`no recordings for ${who}`);
    this.kits.set(who, out);
    return out;
  }

  render(notes: Note[], secs: number, { wet = 1, loud = -17 } = {}): Stereo {
    const n = Math.ceil(secs * RATE), dry: Stereo = [new Float32Array(n), new Float32Array(n)], send: Stereo = [new Float32Array(n), new Float32Array(n)];
    const turns = new Map<string, number>();
    let seed = 11;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const note of [...notes].sort((a, b) => a.at - b.at)) {
      const p: Player = PLAYERS[note.who], kit = this.kit(note.who), want = p.layers ? (note.vel > 0.55 ? 1 : 0) : 0;
      const near = (list: Sample[]) => Math.min(...list.map((s) => Math.abs(s.midi - note.midi)));
      const layer = kit.filter((s) => s.layer === want), pool = layer.length && near(layer) <= near(kit) + 3 ? layer : kit;
      const close = near(pool), same = p.plain ? pool : pool.filter((s) => Math.abs(s.midi - note.midi) === close);
      const key = `${note.who}${note.midi}`, turn = (turns.get(key) ?? 0) + 1;
      turns.set(key, turn);
      const s = same[p.plain && note.who === 'swell' ? (note.len > 3.2 ? same.length - 1 : 0) : turn % same.length]!;
      const step = p.plain ? s.rate / RATE : (hz(note.midi) / hz(s.midi)) * 2 ** (-s.cents / 1200) * (s.rate / RATE);
      const human = p.plain ? 0 : (random() - 0.5) * (p.plucked ? 0.012 : 0.03);
      const from = Math.round((note.at + human) * RATE), attack = p.attack ?? 0.002, release = p.release ?? 0.3;
      const [l, r] = s.data, size = l.length - 2, total = Math.ceil((note.len + release) * RATE);
      // long notes go round the steady middle of the recording
      const loopA = size * 0.38, loopB = size * 0.8, fade = Math.min((loopB - loopA) * 0.35, s.rate * 0.7), sustained = !p.plucked && !p.plain;
      const gain = p.level * (0.16 + 0.84 * note.vel ** 1.35) * (0.96 + random() * 0.08), right = Math.cos((1 - p.pan) * Math.PI / 4) * Math.SQRT2, left = Math.cos((1 + p.pan) * Math.PI / 4) * Math.SQRT2;
      const read = (d: Float32Array, at: number) => { const i = at | 0, f = at - i; return i >= size ? 0 : d[i]! + (d[i + 1]! - d[i]!) * f; };
      let at = 0;
      for (let i = 0; i < total; i++, at += step) {
        const o = from + i;
        if (o >= n) break;
        let mix = 0, other = 0;
        if (sustained && at > loopB) at -= loopB - loopA;
        if (sustained && at > loopB - fade && (total - i) * step > loopB - at) { mix = (at - loopB + fade) / fade; other = at - (loopB - loopA); }
        else if (at >= size) break;
        if (o < 0) continue;
        const t = i / RATE, k = Math.min(1, t / note.len);
        let e = gain * (1 + ((note.to ?? 1) - 1) * k * k * (3 - 2 * k));
        if (t < attack) e *= Math.sin((t / attack) * Math.PI / 2);
        if (t > note.len) e *= Math.cos(((t - note.len) / release) * Math.PI / 2) ** 2;
        const a = Math.cos(mix * Math.PI / 2), z = Math.sin(mix * Math.PI / 2);
        const vl = (read(l, at) * a + (mix ? read(l, other) * z : 0)) * e, vr = (read(r, at) * a + (mix ? read(r, other) * z : 0)) * e;
        // narrow the recording a little, then place it
        const mid = (vl + vr) / 2, L = (mid + (vl - mid) * 0.6) * left, R = (mid + (vr - mid) * 0.6) * right;
        dry[0][o]! += L; dry[1][o]! += R; send[0][o]! += L * p.wet; send[1][o]! += R * p.wet;
      }
    }
    const hall = [0, 1].map((c) => convolve(send[c]!, room(c))) as Stereo;
    return master([0, 1].map((c) => dry[c]!.map((v, i) => v + hall[c]![i]! * wet)) as Stereo, loud);
  }
}

// drums are not named by note, so listen for the strongest one
function drum(x: Float32Array, rate: number): number {
  let best = 0, midi = 48;
  for (let m = 38; m <= 58; m += 0.25) {
    const w = (2 * Math.PI * hz(m)) / rate; let re = 0, im = 0;
    for (let i = 0; i < Math.min(x.length, rate); i++) { re += x[i]! * Math.cos(w * i); im += x[i]! * Math.sin(w * i); }
    const p = re * re + im * im;
    if (p > best) { best = p; midi = m; }
  }
  return midi;
}

// a warm hall, made of noise that gets darker as it fades
function room(side: number): Float32Array {
  const n = Math.round(RATE * 3.2), out = new Float32Array(n);
  let seed = 7919 + side * 104729, low = 0, lower = 0, sum = 0;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  const wait = Math.round(RATE * 0.022);
  for (let i = wait; i < n; i++) {
    const t = (i - wait) / RATE;
    low += (random() - low) * (0.5 * Math.exp(-t * 1.5) + 0.06);
    lower += (low - lower) * 0.02;
    out[i] = (low - lower) * Math.exp(-t * 2.35) * Math.min(1, t / 0.012);
  }
  for (const [ms, g] of [[11, 0.5], [17, 0.42], [23, 0.36], [31, 0.3], [41, 0.24]] as const) out[Math.round((RATE * (ms + side * 1.7)) / 1000)]! += g * 0.12;
  for (const v of out) sum += v * v;
  const k = 0.85 / Math.sqrt(sum);
  return out.map((v) => v * k);
}
function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((inverse ? 2 : -2) * Math.PI) / len, half = len >> 1, cos = new Float64Array(half), sin = new Float64Array(half);
    for (let k = 0; k < half; k++) { cos[k] = Math.cos(a * k); sin[k] = Math.sin(a * k); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
      const p = i + k, q = p + half, xr = re[q]! * cos[k]! - im[q]! * sin[k]!, xi = re[q]! * sin[k]! + im[q]! * cos[k]!;
      re[q] = re[p]! - xr; im[q] = im[p]! - xi; re[p]! += xr; im[p]! += xi;
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i]! /= n; im[i]! /= n; }
}
function convolve(x: Float32Array, h: Float32Array): Float32Array {
  const size = 1 << 18, block = size - h.length, out = new Float32Array(x.length), hr = new Float64Array(size), hi = new Float64Array(size);
  hr.set(h); fft(hr, hi);
  for (let at = 0; at < x.length; at += block) {
    const re = new Float64Array(size), im = new Float64Array(size);
    re.set(x.subarray(at, at + block)); fft(re, im);
    for (let i = 0; i < size; i++) { const a = re[i]!, b = im[i]!; re[i] = a * hr[i]! - b * hi[i]!; im[i] = a * hi[i]! + b * hr[i]!; }
    fft(re, im, true);
    for (let i = 0; i < size && at + i < out.length; i++) out[at + i]! += re[i]!;
  }
  return out;
}
// takes the rumble out, sets the level of the loud parts, and rounds off the peaks
function master(x: Stereo, loud: number): Stereo {
  for (const c of x) { let y = 0, was = 0; const k = 1 - (2 * Math.PI * 28) / RATE; for (let i = 0; i < c.length; i++) { const v = c[i]!; y = k * (y + v - was); was = v; c[i] = y; } }
  const parts: number[] = [], w = RATE;
  for (let i = 0; i + w <= x[0].length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += x[0][j]! ** 2 + x[1][j]! ** 2; parts.push(s / (2 * w)); }
  parts.sort((a, b) => b - a);
  const top = parts.slice(0, Math.max(1, Math.round(parts.length * 0.15))).reduce((a, b, _, all) => a + b / all.length, 0), gain = 10 ** (loud / 20) / Math.sqrt(top + 1e-12);
  // looks 5 ms ahead, so it turns down before a peak and not after it
  const ahead = Math.round(RATE * 0.005), LIMIT = 0.89, n = x[0].length;
  let g = 1;
  const l = new Float32Array(n), r = new Float32Array(n);
  const need = new Float32Array(n + ahead).fill(1);
  for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(x[0][i]!), Math.abs(x[1][i]!)) * gain; if (p > LIMIT) { const v = LIMIT / p; for (let j = Math.max(0, i - ahead); j <= i; j++) if (need[j]! > v) need[j] = v; } }
  for (let i = 0; i < n; i++) {
    const to = need[i]!;
    g = to < g ? g + (to - g) * 0.03 : g + (to - g) * 0.0001;
    const v = Math.min(g, to < g ? to + (g - to) * 0.2 : 1);
    l[i] = Math.max(-0.97, Math.min(0.97, x[0][i]! * gain * v)); r[i] = Math.max(-0.97, Math.min(0.97, x[1][i]! * gain * v));
  }
  return [l, r];
}

export function writeWav(file: string, [l, r]: Stereo): void {
  const b = Buffer.alloc(44 + l.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + l.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) { b.writeInt16LE(Math.round(l[i]! * 32767), 44 + i * 4); b.writeInt16LE(Math.round(r[i]! * 32767), 46 + i * 4); }
  writeFileSync(file, b);
}
