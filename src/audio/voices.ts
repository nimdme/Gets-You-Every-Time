import type { Voice } from './score.ts';

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function sing(ctx: BaseAudioContext, out: AudioNode, voice: Voice, midi: number, at: number, secs: number, gain: number): void {
  const f = hz(midi);
  const tone = (type: OscillatorType, freq: number, peak: number, rise: number, end: number, to: AudioNode, hold = 0, detune = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + rise);
    if (hold > rise) g.gain.setValueAtTime(peak, at + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + end);
    o.connect(g).connect(to); o.start(at); o.stop(at + end + 0.02);
  };
  const low = (freq: number) => { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = freq; l.connect(out); return l; };
  switch (voice) {
    case 'box': for (const [ratio, level] of [[1, 1], [3.01, 0.22], [5.4, 0.07]] as const) tone('sine', f * ratio, gain * level, 0.004, (0.9 + secs * 0.85) / ratio ** 0.5, out); break;
    case 'toy': for (const [ratio, level] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) tone('sine', f * ratio, gain * level, 0.003, 0.55 / ratio ** 0.4, out); break;
    case 'organ': for (const [ratio, level] of [[1, 1], [2, 0.5], [3, 0.22], [4, 0.2]] as const) tone('sine', f * ratio, gain * level, 0.03, secs + 0.09, out, secs, ratio * 2); break;
    case 'pizz': tone('triangle', f, gain, 0.003, 0.3, low(1500)); tone('sine', f * 2, gain * 0.25, 0.002, 0.12, out); break;
    case 'piano': {
      const l = low(Math.min(5200, 1500 + gain * 6000)), ring = 1.1 + secs * 0.9;
      for (const [ratio, level] of [[1, 1], [2.001, 0.42], [3.004, 0.2], [4.01, 0.1], [5.02, 0.05]] as const) tone('sine', f * ratio, gain * level, 0.006, ring / ratio ** 0.7, l);
      break;
    }
    case 'strings': { const l = low(Math.min(2400, 500 + f * 1.8)); for (const d of [-7, 0, 6]) tone('sawtooth', f, gain * 0.5, Math.min(0.35, secs * 0.4), secs + 0.35, l, secs * 0.85, d); break; }
  }
}

// how long a note can be heard, in seconds. Never shorter than what sing() plays
const RING: Record<Voice, (secs: number) => number> = { box: (s) => 0.9 + s * 0.85, toy: () => 0.55, organ: (s) => s + 0.09, pizz: () => 0.3, piano: (s) => 1.1 + s * 0.9, strings: (s) => s + 0.35 };

// A note is up to five oscillators, and a phone cannot keep up with a whole tune of them: the sound crackles and drops out.
// So each note is worked out once, off to the side, and after that it is a single recording. Until it is there, it is sung live.
export class Choir {
  private made = new Map<string, AudioBuffer | null>();
  private queue: Promise<void> = Promise.resolve();
  private key(voice: Voice, midi: number, secs: number, gain: number): string { return `${voice} ${midi} ${secs.toFixed(3)} ${gain}`; }
  // so many notes are only worth keeping for as long as they are played
  forget(): void { this.made = new Map(); }
  learn(rate: number, voice: Voice, midi: number, secs: number, gain: number): void {
    const { made } = this, key = this.key(voice, midi, secs, gain);
    if (made.has(key)) return;
    made.set(key, null);
    // one at a time, or they would get in the way of what is playing
    this.queue = this.queue.then(async () => {
      if (made !== this.made) return;
      const ctx = new OfflineAudioContext(1, Math.ceil((RING[voice](secs) + 0.03) * rate), rate);
      sing(ctx, ctx.destination, voice, midi, 0, secs, gain);
      made.set(key, await ctx.startRendering());
    }).catch(() => {});
  }
  sing(ctx: AudioContext, out: AudioNode, voice: Voice, midi: number, at: number, secs: number, gain: number): void {
    const buffer = this.made.get(this.key(voice, midi, secs, gain));
    if (!buffer) { this.learn(ctx.sampleRate, voice, midi, secs, gain); sing(ctx, out, voice, midi, at, secs, gain); return; }
    const s = ctx.createBufferSource();
    s.buffer = buffer; s.connect(out); s.start(at);
  }
}

export function echo(ctx: BaseAudioContext): ConvolverNode {
  const n = Math.round(ctx.sampleRate * 2.4), buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); let last = 0; for (let i = 0; i < n; i++) { last += (Math.random() * 2 - 1 - last) * 0.35; d[i] = last * (1 - i / n) ** 3; } }
  const v = ctx.createConvolver();
  v.buffer = buffer;
  return v;
}
