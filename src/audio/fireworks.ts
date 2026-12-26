// Real fireworks. The bangs and the crackle are recordings, the open field around them is made here.
const files = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i + 1}`);
const URLS: Record<string, string> = Object.fromEntries(Object.entries(import.meta.glob<string>('./fireworks/*.mp3', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [/(\w+)\.mp3$/.exec(path)![1]!, url]));
export interface Bank { sounds: Record<string, AudioBuffer>; out: AudioNode; hills: ConvolverNode }

export async function loadFireworks(ctx: BaseAudioContext, out: AudioNode): Promise<Bank> {
  const sounds = Object.fromEntries(await Promise.all(Object.entries(URLS).map(async ([name, url]) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status}`);
    return [name, await ctx.decodeAudioData(await r.arrayBuffer())] as const;
  })));
  // one echo for all of them, it is a lot of work for a phone
  const hills = ctx.createConvolver();
  hills.buffer = field(ctx);
  hills.connect(out);
  return { sounds, out, hills };
}

// What comes back from the hills: a few separate echoes, then a long roll that gets darker as it goes.
function field(ctx: BaseAudioContext): AudioBuffer {
  const secs = 3.4, rate = ctx.sampleRate, out = ctx.createBuffer(2, Math.round(secs * rate), rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = out.getChannelData(ch), echoes = [[0.19, 0.5], [0.34, 0.42], [0.57, 0.34], [0.93, 0.24], [1.4, 0.15]].map(([t, v]) => [t! + ch * 0.013, v!] as const);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate, k = 0.32 * Math.exp(-t * 1.5) + 0.012;
      low += (Math.random() * 2 - 1 - low) * k;
      let level = 0.16 * Math.min(1, t / 0.12) * Math.exp(-t * 1.5);
      for (const [at, v] of echoes) if (t > at) level += v * Math.exp(-(t - at) * 26);
      d[i] = low * level * Math.min(1, (secs - t) / 0.4);
    }
  }
  return out;
}

const any = (a: number, b: number) => a + Math.random() * (b - a);
let last = '';
function pick(names: string[]): string { const left = names.filter((n) => n !== last); return (last = left[Math.floor(Math.random() * left.length)]!); }

// far: 0 is overhead, 1 is behind the hills. pan: -1 to 1. The light comes first, and the bang a moment later.
export function explode(ctx: BaseAudioContext, { sounds, out, hills }: Bank, { far, pan, at = ctx.currentTime }: { far: number; pan: number; at?: number }): void {
  const air = ctx.createBiquadFilter(), side = ctx.createStereoPanner(), dry = ctx.createGain(), wet = ctx.createGain(), start = at + 0.08 + far * 0.3;
  // far away only the low part gets through
  air.type = 'lowpass'; air.frequency.value = 13000 * (1 - far) ** 2 + 750; air.Q.value = 0.3;
  side.pan.value = pan * 0.7;
  dry.gain.value = 0.42 * (1 - far * 0.72); wet.gain.value = 0.24 * (1 - far * 0.35);
  air.connect(dry).connect(side).connect(out);
  air.connect(wet).connect(hills);
  const play = (name: string, when: number, speed: number, gain: number) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = sounds[name]!; s.playbackRate.value = speed; g.gain.value = gain;
    s.connect(g).connect(air); s.start(when);
  };
  const boom = pick(files('boom', 4));
  play(boom, start, any(0.82, 1.02), 1);
  // the same bang an octave down is the thump you feel
  play(boom, start, any(0.42, 0.5), 0.75 * (1 - far * 0.3));
  if (Math.random() < 0.65) play(pick(files('crackle', 3)), start + any(0.25, 0.5), any(0.95, 1.12), any(0.35, 0.6));
  setTimeout(() => { side.disconnect(); wet.disconnect(); }, (start - ctx.currentTime + 8) * 1000);
}

// A rocket on its way up. Start it a second before it bursts.
export function rise(ctx: BaseAudioContext, { sounds, out }: Bank, { pan, at = ctx.currentTime }: { pan: number; at?: number }): void {
  const s = ctx.createBufferSource(), g = ctx.createGain(), side = ctx.createStereoPanner();
  s.buffer = sounds.rise!; s.playbackRate.value = any(0.9, 1.15); g.gain.value = any(0.07, 0.11); side.pan.value = pan * 0.7;
  s.connect(g).connect(side).connect(out); s.start(at);
}
