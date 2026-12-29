import { arrange, BEATS, chordAt, ECHO, PACE, PARADE, parade, returning, shade, type Note } from './score.ts';
import { explode, loadFireworks, rise, type Bank } from './fireworks.ts';
import { Choir, echo, hz, sing } from './voices.ts';
import { AIR_RATE, bakeSlowly, mixOf, type Layer } from './air.ts';
import { crunch, SNOW_RATE } from './snow.ts';
import type { Ground } from '../core/ground.ts';

export type Mood = 'clock' | 'hush' | 'tune' | 'found' | 'room' | 'still' | 'parade' | 'record';
// where something is heard. pan: -1 to 1, far: 0 here, 1 out of earshot
export interface Where { pan: number; far: number }
// the ones without a note in them. A little different each time
const VARIED: ReadonlySet<string> = new Set(['plop', 'flap', 'clop', 'creak', 'quack', 'jump', 'land', 'drop', 'slide', 'splash', 'drum', 'glide', 'scrape', 'fold', 'settle', 'step', 'whoosh']);
// where nothing may lie under the music: the last scene, the still water and the credits
const HUSHED: ReadonlySet<Mood> = new Set<Mood>(['room', 'still', 'found', 'parade', 'record']);
const AIR = 0.55;
const LEVEL: Record<Mood, number> = { clock: 0, hush: 0.55, tune: 1, found: 0.9, room: 0, still: 0, parade: 0.85, record: 0 };
// All of these are the tune of the game, played by scripts/compose.ts and timed to cues.ts.
const RECORDING = new URL('./parade.mp3', import.meta.url).href;
// the last scene, and the still water
const PIECES = {
  water: new URL('./water.mp3', import.meta.url).href,
  looking: new URL('./looking.mp3', import.meta.url).href, waiting: new URL('./waiting.mp3', import.meta.url).href,
  found: new URL('./found.mp3', import.meta.url).href, mornings: new URL('./mornings.mp3', import.meta.url).href,
};
export type Piece = keyof typeof PIECES;
const AFTER: Partial<Record<Piece, Piece>> = { looking: 'waiting', waiting: 'found', found: 'mornings' };
const PIECE_LEVEL = 0.95;
// the part of `waiting` that repeats, in seconds
const LOOP = [4, 12] as const;
const RECORD_LEVEL = 0.9;

// an empty wav
const silence = () => {
  const n = 800, v = new DataView(new ArrayBuffer(44 + n)), text = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); text(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
};

export type Sound = 'plip' | 'plop' | 'flap' | 'clop' | 'creak' | 'tick' | 'tock' | 'whoosh' | 'bonk' | 'twang' | 'drum' | 'turn' | 'coat' | 'wind' | 'caught' | 'tumble' | 'crayon' | 'rain' | 'whistle' | 'burst' | 'paper' | 'pop' | 'bell' | 'quack' | 'splash' | 'glide' | 'lantern' | 'bench' | 'crash' | 'door' | 'curtain' | 'jump' | 'land' | 'drop' | 'slide' | 'fall' | 'spring' | 'shove' | 'balloon' | 'done' | 'scrape' | 'fold' | 'settle';

// A phone's shortest wait leaves no room for a busy moment, and then the sound breaks up. A few ms more and it holds.
const wait = (): AudioContextOptions => ({ latencyHint: matchMedia('(pointer: coarse)').matches ? 'balanced' : 'interactive' });

export class Audio {
  private ctx: AudioContext | null = null;
  private music!: GainNode;
  private sound!: GainNode;
  private noise!: AudioBuffer;
  private beat = 0;
  private nextAt = 0;
  private timer = 0;
  private mood: Mood = 'clock';
  private playing = 1;
  private notes: Note[] = [];
  private choir = new Choir();
  private wet!: GainNode;
  private high!: GainNode;
  private height = 1;
  private record: HTMLAudioElement | null = null;
  private recordLevel!: GainNode;
  private recordStop = 0;
  private prepared = false;
  private tune!: GainNode;
  private lastChime = 0;
  private next: number | null = null;
  private levels = { music: 0.6, sound: 0.8 };

  // browsers won't play anything until you press something
  start(): void {
    this.unlock();
    if (this.ctx) { this.resume(); return; }
    try { this.ctx = new AudioContext(wait()); } catch { return; }
    const out = this.ctx.createDynamicsCompressor();
    out.threshold.value = -9; out.knee.value = 9; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.2;
    out.connect(this.ctx.destination);
    this.music = this.ctx.createGain(); this.music.connect(out);
    this.tune = this.ctx.createGain(); this.tune.gain.value = 0; this.tune.connect(this.music);
    this.high = this.ctx.createGain(); this.high.connect(this.tune);
    this.wet = this.ctx.createGain(); this.wet.gain.value = ECHO[1]!; this.tune.connect(this.wet).connect(echo(this.ctx)).connect(this.music);
    this.recordLevel = this.ctx.createGain(); this.recordLevel.gain.value = 0; this.recordLevel.connect(this.music);
    this.sound = this.ctx.createGain(); this.sound.connect(out); this.to = this.sound;
    this.setLevels(this.levels.music, this.levels.sound);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.nextAt = this.ctx.currentTime + 0.3;
    this.timer = window.setInterval(() => this.schedule(), 80);
    this.breathe();
  }
  setLevels(music: number, sound: number): void {
    this.levels = { music, sound };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.5;
    this.sound.gain.value = sound * 0.7;
  }
  // phones cut the sound for calls and the lock screen, and need another press to bring it back
  wake(): void { if (this.ctx && (this.ctx.state !== 'running' || (this.mood === 'record' && this.record?.paused && !this.record.ended))) this.resume(); }
  // phones only play a recording if a press started it, and the credits are long after the last press.
  // So play a bit of silence now.
  private unlock(): void {
    if (this.record) return;
    this.record = new window.Audio(silence());
    this.record.play().catch(() => {});
  }
  suspend(): void { void this.ctx?.suspend(); this.record?.pause(); }
  resume(): void { void this.ctx?.resume(); if (this.mood === 'record' && !this.record?.ended) void this.record?.play().catch(() => {}); }
  stop(): void { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }

  private schedule(): void {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    if (this.place?.chapter === 5 && this.air && Math.random() < 0.012) this.bird();
    const sounding = LEVEL[this.mood] > 0 || this.tune.gain.value > 0.02;
    // if the tab stalled, skip ahead instead of playing all the late notes at once
    if (this.nextAt < ctx.currentTime) this.nextAt = ctx.currentTime + 0.05;
    while (this.nextAt < ctx.currentTime + 0.4) {
      const b = this.beat % BEATS;
      if (b % 3 === 0 && this.next !== null) {
        this.playing = this.next;
        this.next = null;
        this.wet.gain.setTargetAtTime(ECHO[this.playing]!, this.nextAt, 0.6);
        this.notes = [];
        this.choir.forget();
      }
      if (b === 0 || !this.notes.length) {
        this.notes = arrange(this.playing, Math.floor(this.beat / BEATS));
        // the soonest first
        const pace = PACE[this.playing]!;
        for (const n of [...this.notes].sort((p, q) => (p.at - b + BEATS) % BEATS - (q.at - b + BEATS) % BEATS)) this.choir.learn(ctx.sampleRate, n.voice, n.midi, n.len * pace, n.gain);
      }
      const pace = this.mood === 'found' ? 0.62 : this.mood === 'room' ? 1 / 3 : this.mood === 'parade' ? PARADE : PACE[this.playing]!;
      if (sounding && this.mood !== 'room' && this.mood !== 'still') for (const n of this.mood === 'found' ? returning() : this.mood === 'parade' ? parade(3) : this.notes) {
        if (Math.floor(n.at) !== b || (this.mood === 'hush' && n.tune)) continue;
        this.choir.sing(ctx, n.high ? this.high : this.tune, n.voice, n.midi, this.nextAt + (n.at - b) * pace, n.len * pace, n.gain);
      }
      if (b % 3 === 0 && !['record', 'still', 'parade'].includes(this.mood)) this.hiss(this.nextAt, 0.02, this.mood === 'room' && b % 6 ? 2700 : 3400, 0.03, this.music);
      if ((this.mood === 'clock' || this.mood === 'hush') && b === 31) for (let i = 0; i < 9; i++) this.hiss(this.nextAt + i * 0.13, 0.05, 700 + (i % 3) * 240, 0.05, this.music);
      this.nextAt += pace;
      this.beat++;
    }
  }
  private hiss(at: number, len: number, freq: number, gain: number, out: AudioNode): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq * this.bend; f.Q.value = 2.5;
    g.gain.setValueAtTime(out === this.music ? gain : gain * this.loud, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.5, len + 0.05);
  }
  private sweep(from: number, to: number, len: number, gain: number, type: OscillatorType = 'sine', wait = 0): void {
    const ctx = this.ctx!, at = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from * this.bend, at); o.frequency.exponentialRampToValueAtTime(to * this.bend, at + len);
    g.gain.setValueAtTime(gain * this.loud, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.to); o.start(at); o.stop(at + len);
  }
  chapter(n: number): void { this.next = n; }
  // always change the music through here, or two moods end up playing together
  setMood(mood: Mood): void {
    if ((this.mood === 'clock' || mood === 'found' || mood === 'parade' || this.mood === 'record' || this.mood === 'still') && mood !== this.mood) this.beat = 0;
    if (this.mood === 'record' && mood !== 'record') this.endRecord(1.2);
    if (mood === 'record' && this.mood !== 'record') this.startRecord();
    if (mood !== 'room' && mood !== 'still') this.quiet(1);
    this.mood = mood;
    this.breathe();
    if (mood === 'parade') this.wet?.gain.setTargetAtTime(0.14, this.ctx?.currentTime ?? 0, 0.6);
    this.level(LEVEL[mood], mood === 'tune' ? 0.5 : mood === 'still' ? 0.1 : 0.9);
  }
  // 0 at the bottom, 1 at the top
  climb(height: number): void {
    if (Math.abs(height - this.height) < 0.03) return;
    const falling = height < this.height;
    this.height = height;
    if (this.ctx) this.high.gain.setTargetAtTime(height, this.ctx.currentTime, falling ? 0.25 : 1.2);
  }
  prepare(): void {
    for (const name of Object.keys(PIECES) as Piece[]) this.fetch(name);
    const el = this.record;
    if (!el || !this.ctx || this.prepared) return;
    this.prepared = true;
    el.preload = 'auto';
    el.src = RECORDING;
    el.load();
    this.ctx.createMediaElementSource(el).connect(this.recordLevel);
  }
  private startRecord(): void {
    this.prepare();
    if (!this.record || !this.ctx) return;
    clearTimeout(this.recordStop);
    this.record.currentTime = 0;
    this.fadeRecord(RECORD_LEVEL, 0.5);
    // couldn't play it, use the waltz
    this.record.play().catch(() => { if (this.mood === 'record' && this.ctx?.state === 'running') this.setMood('parade'); });
  }
  private bank: Bank | null = null;
  private banking = false;
  // Fetch them before they are needed. Until they are here, or without a network, there is the old small burst.
  readyFireworks(): void {
    if (!this.ctx || this.bank || this.banking) return;
    this.banking = true;
    loadFireworks(this.ctx, this.sound).then((b) => { this.bank = b; }).catch(() => {}).finally(() => { this.banking = false; });
  }
  // far: 0 to 1, pan: -1 to 1
  firework(far: number, pan = 0): void {
    if (this.ctx?.state !== 'running') return;
    this.duck();
    if (this.bank) explode(this.ctx, this.bank, { far, pan }); else if (far < 0.6) this.play('burst');
  }
  rocket(pan = 0): void {
    if (this.ctx?.state !== 'running') return;
    if (this.bank) rise(this.ctx, this.bank, { pan }); else this.play('whistle');
  }
  private bytes = new Map<Piece, Promise<ArrayBuffer>>();
  private piece: { name: Piece; out: GainNode; source: AudioBufferSourceNode | null } | null = null;
  private fetch(name: Piece): Promise<ArrayBuffer> {
    let p = this.bytes.get(name);
    if (!p) { p = fetch(PIECES[name]).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }); p.catch(() => this.bytes.delete(name)); this.bytes.set(name, p); }
    return p;
  }
  // so it is there when it is needed
  ready(name: Piece): void { this.fetch(name).catch(() => {}); }
  private unpacked = new Map<Piece, Promise<AudioBuffer>>();
  private unpack(name: Piece): Promise<AudioBuffer> {
    let p = this.unpacked.get(name);
    if (!p) {
      const ctx = this.ctx!;
      // decoding empties the bytes, so give it a copy
      p = this.fetch(name).then((b) => ctx.decodeAudioData(b.slice(0)));
      p.catch(() => this.unpacked.delete(name));
      this.unpacked.set(name, p);
    }
    return p;
  }
  // The last scene and the still water. If the recording is late, it joins in where it should be by now.
  // instead: what to play if it cannot be fetched. fade: how long the piece before it takes to go, in seconds
  scene(name: Piece, instead?: Mood, fade = 1.2): void {
    if (!this.ctx || this.piece?.name === name) return;
    this.quiet(fade);
    const ctx = this.ctx, out = ctx.createGain(), from = ctx.currentTime, now = (this.piece = { name, out, source: null as AudioBufferSourceNode | null });
    out.gain.value = PIECE_LEVEL;
    out.connect(this.music);
    const recording = this.unpack(name);
    // it is large, so don't keep it once it is playing
    this.unpacked.delete(name);
    // unpacking takes a moment, so the one after it is made ready now, or there would be a gap between them
    const next = AFTER[name];
    if (next) this.unpack(next).catch(() => {});
    void recording.then((buffer) => {
      if (this.piece !== now) return;
      const source = (now.source = ctx.createBufferSource()), late = Math.max(0, ctx.currentTime - from);
      source.buffer = buffer;
      if (name === 'waiting') { source.loop = true; [source.loopStart, source.loopEnd] = LOOP; }
      source.connect(out);
      if (late > 0.15) { out.gain.value = 0; out.gain.setTargetAtTime(PIECE_LEVEL, ctx.currentTime, 0.2); }
      const at = late > 0.15 ? late : 0;
      if (name === 'waiting' || at < buffer.duration) source.start(0, name === 'waiting' ? at % LOOP[1] : at);
    }).catch(() => { if (instead && this.piece === now) this.setMood(instead); });
  }
  quiet(secs: number): void {
    const p = this.piece, ctx = this.ctx;
    this.piece = null;
    if (!p || !ctx) return;
    p.out.gain.cancelScheduledValues(ctx.currentTime);
    p.out.gain.setTargetAtTime(0, ctx.currentTime, secs / 3);
    try { p.source?.stop(ctx.currentTime + secs * 2); } catch { /* it never started */ }
  }
  endRecord(secs: number): void {
    this.fadeRecord(0, secs / 3);
    clearTimeout(this.recordStop);
    this.recordStop = window.setTimeout(() => this.record?.pause(), secs * 1500);
  }
  private fadeRecord(to: number, pull: number): void {
    if (!this.ctx) return;
    this.recordLevel.gain.cancelScheduledValues(this.ctx.currentTime);
    this.recordLevel.gain.setTargetAtTime(to, this.ctx.currentTime, pull);
  }
  private level(to: number, secs: number, at = this.ctx?.currentTime ?? 0): void {
    if (!this.ctx) return;
    this.tune.gain.cancelScheduledValues(at);
    this.tune.gain.setTargetAtTime(to, at, secs);
  }
  private duck(): void {
    if (this.mood !== 'tune' || !this.ctx) return;
    this.level(0.45, 0.04);
    this.tune.gain.setTargetAtTime(1, this.ctx.currentTime + 0.45, 0.5);
  }
  private chord(): number[] {
    if (this.mood === 'clock') return [72, 76, 79, 84, 88, 91].map((m) => shade(this.playing, m));
    const [root, third, fifth] = chordAt(this.playing, Math.floor(((this.beat + BEATS - 1) % BEATS) / 3)), up = root > 54 ? 12 : 24;
    return [root, third, fifth, root + 12, third + 12, fifth + 12].map((m) => m + up);
  }
  chime(i: number): void {
    if (this.ctx?.state !== 'running') return;
    const notes = this.chord(), now = this.ctx.currentTime;
    let at = now;
    if (this.mood !== 'clock') {
      const half = PACE[this.playing]! / 2;
      at = this.nextAt - Math.floor((this.nextAt - now) / half) * half;
      if (at - this.lastChime < half * 0.9) return;
    }
    this.lastChime = at;
    sing(this.ctx, this.music, 'box', notes[(i * 2) % notes.length]!, at, 0.5, 0.17);
  }
  play(name: Sound, where?: Where): void {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime, notes = this.chord();
    if (['done', 'bell', 'burst', 'crash', 'shove'].includes(name)) this.duck();
    this.vary(VARIED.has(name), where);
    switch (name) {
      case 'crayon': this.hiss(now, 0.07 + Math.random() * 0.08, 2300 + Math.random() * 900, 0.16, this.to); break;
      case 'wind': this.blow(now); break;
      case 'caught': this.hiss(now, 0.1, 380, 0.5, this.to); this.sweep(hz(notes[0]! - 12), hz(notes[0]! - 12), 0.8, 0.16); break;
      case 'tumble': this.sweep(80, 32, 0.7, 0.7, 'triangle'); break;
      case 'rain': this.hiss(now, 0.5, 1500, 0.09, this.to); break;
      case 'bonk': this.sweep(310, 95, 0.16, 0.5, 'triangle'); this.sweep(720, 240, 0.07, 0.16, 'square'); this.hiss(now, 0.05, 1100, 0.7, this.to); this.sweep(260, 520, 0.5, 0.07, 'sine', 0.1); break;
      case 'twang': for (let i = 0; i < 7; i++) this.sweep(i % 2 ? 300 : 390, i % 2 ? 390 : 300, 0.055, 0.2 - i * 0.024, 'triangle', i * 0.05); this.sweep(500, 1250, 0.32, 0.08, 'sine', 0.03); break;
      case 'tick': case 'tock': this.sweep(name === 'tick' ? 1150 : 860, name === 'tick' ? 700 : 520, 0.05, 0.2, 'triangle'); this.hiss(now, 0.025, 2600, 0.2, this.to); break;
      case 'whoosh': for (let i = 0; i < 4; i++) this.hiss(now + i * 0.06, 0.16, 500 + i * 260, 0.18 + i * 0.06, this.to); break;
      case 'whistle': this.sweep(480, 1500, 0.55, 0.035); break;
      case 'burst': this.sweep(90, 40, 0.5, 0.3, 'triangle'); for (let i = 0; i < 7; i++) this.hiss(now + 0.05 + i * 0.06, 0.05, 3000 + i * 300, 0.16, this.to); break;
      case 'paper': this.hiss(now, 0.16, 1100, 0.3, this.to); break;
      case 'pop': this.sweep(520, 110, 0.09, 0.45, 'triangle'); this.hiss(now, 0.05, 1700, 0.9, this.to); break;
      case 'bell': [notes[3]!, notes[4]!, notes[5]!].forEach((m) => this.sweep(hz(m), hz(m), 1.5, 0.11, 'sine', 0.28)); break;
      case 'quack': this.sweep(420, 250, 0.13, 0.1, 'sawtooth'); break;
      case 'splash': this.hiss(now, 0.16, 420, 1, this.to); this.hiss(now + 0.03, 0.55, 900, 0.75, this.to); this.hiss(now + 0.12, 0.7, 2600, 0.22, this.to); this.sweep(210, 58, 0.24, 0.45); this.sweep(260, 640, 0.11, 0.12, 'sine', 0.24); this.sweep(340, 820, 0.09, 0.08, 'sine', 0.36); break;
      case 'plop': this.hiss(now, 0.24, 760, 0.42, this.to); this.sweep(250, 520, 0.1, 0.16, 'sine', 0.03); break;
      case 'plip': { const up = 620 + Math.random() * 700; this.sweep(up, up * 1.7, 0.05, 0.028); break; }
      case 'flap': for (let i = 0; i < 4; i++) this.hiss(now + i * 0.075, 0.05, 520 + (i % 2) * 260, 0.3, this.to); break;
      case 'clop': this.sweep(760, 420, 0.05, 0.2, 'triangle'); this.sweep(620, 360, 0.05, 0.16, 'triangle', 0.09); break;
      case 'creak': for (let i = 0; i < 5; i++) this.sweep(210 + i * 16, 190 + i * 20, 0.05, 0.05, 'sawtooth', i * 0.055); break;
      case 'glide': this.hiss(now, 0.35, 650, 0.35, this.to); break;
      case 'lantern': [notes[1]!, notes[2]!, notes[3]!].forEach((m, i) => this.sweep(hz(m), hz(m), 0.45, 0.16, 'sine', i * 0.06)); break;
      case 'bench': this.sweep(hz(notes[0]!), hz(notes[0]!), 0.6, 0.14); this.sweep(hz(notes[1]!), hz(notes[1]!), 0.7, 0.12, 'sine', 0.12); break;
      case 'crash': this.sweep(120, 38, 0.4, 0.7, 'triangle'); this.hiss(now, 0.25, 320, 1, this.to); break;
      case 'door': this.hiss(now, 0.05, 1300, 0.35, this.to); this.sweep(150, 95, 0.12, 0.16, 'triangle', 0.02); this.hiss(now + 0.12, 0.7, 320, 0.16, this.to); break;
      case 'curtain': this.hiss(now, 0.55, 900, 0.3, this.to); break;
      case 'jump': this.sweep(230, 390, 0.12, 0.18); break;
      case 'land': this.hiss(now, 0.07, 260, 0.5, this.to); break;
      case 'drop': this.sweep(190, 55, 0.25, 0.4, 'triangle'); this.hiss(now, 0.12, 900, 0.5, this.to); break;
      case 'slide': this.hiss(now, 0.28, 480, 0.6, this.to); break;
      case 'fall': this.sweep(620, 150, 0.4, 0.2); break;
      case 'spring': this.sweep(140, 720, 0.3, 0.3, 'triangle'); break;
      case 'drum': this.sweep(150, 62, 0.22, 0.5, 'triangle'); this.hiss(now, 0.05, 420, 0.5, this.to); break;
      case 'turn': this.sweep(320, 210, 0.16, 0.12, 'triangle'); this.hiss(now, 0.22, 620, 0.35, this.to); break;
      case 'coat': this.hiss(now, 0.3, 780, 0.45, this.to); break;
      case 'shove': this.sweep(170, 60, 0.18, 0.6, 'square'); this.hiss(now, 0.1, 1400, 0.8, this.to); break;
      case 'balloon': this.sweep(700, 1100, 0.16, 0.12); break;
      case 'scrape': this.hiss(now, 0.13, 1500, 0.2, this.to); this.hiss(now + 0.04, 0.12, 900, 0.16, this.to); break;
      case 'fold': this.hiss(now, 0.12, 480, 0.2, this.to); break;
      case 'settle': this.sweep(130, 62, 0.13, 0.14, 'triangle'); this.hiss(now, 0.06, 420, 0.3, this.to); break;
      case 'done': notes.slice(0, 4).forEach((m, i) => this.sweep(hz(m), hz(m), 0.5, 0.16, 'sine', i * 0.09)); break;
    }
    this.vary(false);
  }
  // his feet, on what he is standing on. hard: 0 for a step, up to 1 for a long fall
  touch(ground: Ground, hard = 0, where?: Where): void {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime, k = hard ? 0.15 + hard * 0.6 : 0.07, long = 1 + hard;
    this.vary(true, where);
    switch (ground) {
      case 'wood': this.sweep(170, 88, 0.05 * long, 0.55 * k, 'triangle'); this.hiss(now, 0.035 * long, 620, 0.9 * k, this.to); break;
      case 'snow': this.crunch(hard); break;
      case 'drum': this.sweep(128, 74, 0.11 * long, 0.7 * k, 'triangle'); break;
      case 'ride': this.sweep(980, 640, 0.045 * long, 0.2 * k, 'triangle'); this.sweep(240, 150, 0.06 * long, 0.4 * k, 'triangle'); break;
      case 'word': this.sweep(330, 210, 0.05 * long, 0.4 * k, 'triangle'); this.hiss(now, 0.03 * long, 1900, 0.4 * k, this.to); break;
    }
    this.vary(false);
  }
  // a few of each, and never the same one twice in a row
  private snow: { steps: AudioBuffer[]; falls: AudioBuffer[] } | null = null;
  private trodden = 0;
  private tread(): { steps: AudioBuffer[]; falls: AudioBuffer[] } {
    const make = (seed: number, hard: number) => { const data = crunch(seed, hard), b = this.ctx!.createBuffer(1, data.length, SNOW_RATE); b.copyToChannel(data, 0); return b; };
    return (this.snow ??= { steps: [1, 2, 3, 4, 5, 6].map((i) => make(i, 0)), falls: [7, 8, 9].map((i) => make(i, 0.8)) });
  }
  private crunch(hard: number): void {
    const all = hard > 0.3 ? this.tread().falls : this.tread().steps, s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    this.trodden = (this.trodden + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length;
    s.buffer = all[this.trodden]!; s.playbackRate.value = this.bend;
    g.gain.value = (0.2 + hard * 0.55) * this.loud;
    s.connect(g).connect(this.to); s.start();
  }
  // a gust gets up, and dies down again
  private blow(at: number): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(220, at); f.frequency.linearRampToValueAtTime(400, at + 0.7); f.frequency.linearRampToValueAtTime(240, at + 2);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.6); g.gain.setTargetAtTime(0, at + 0.8, 0.35);
    s.connect(f).connect(g).connect(this.to); s.start(at, Math.random() * 0.5); s.stop(at + 2.6);
  }
  private to!: AudioNode;
  private bend = 1;
  private loud = 1;
  private vary(on: boolean, where?: Where): void {
    this.bend = on ? 0.94 + Math.random() * 0.12 : 1;
    this.loud = on ? 0.86 + Math.random() * 0.2 : 1;
    this.to = this.sound;
    if (!where || (Math.abs(where.pan) < 0.05 && where.far <= 0)) return;
    this.loud *= 1 - 0.85 * Math.min(1, Math.max(0, where.far));
    if (!this.ctx!.createStereoPanner) return;
    const pan = this.ctx!.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, where.pan));
    pan.connect(this.sound);
    this.to = pan;
  }

  // The air of the room he is in, or none at all.
  private place: Parameters<typeof mixOf>[0] | null = null;
  // only the ones that can be heard. A silent one would still be work
  private layers = new Map<Layer, { g: GainNode; s: AudioBufferSourceNode }>();
  // null while it is being made
  private airs = new Map<Layer, AudioBuffer | null>();
  private blowing = 0;
  around(room: Parameters<typeof mixOf>[0] | null): void { this.place = room; if (this.ctx && (room?.chapter === 3 || room?.chapter === 4)) this.tread(); this.breathe(); }
  gust(on: number): void { if (Math.abs(on - this.blowing) > 0.05) { this.blowing = on; this.breathe(); } }
  // how much of it can be heard, for tests
  get air(): number { return this.place && !HUSHED.has(this.mood) ? Object.values(mixOf(this.place)).reduce((a, b) => a + b, 0) : 0; }
  private breathe(): void {
    const { ctx } = this;
    if (!ctx) return;
    const mix = this.air ? mixOf(this.place!) : {}, windy = 1 + this.blowing * 0.5;
    for (const name of Object.keys(mix) as Layer[]) {
      const buffer = this.airs.get(name);
      if (buffer && !this.layers.has(name)) {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buffer; s.loop = true; g.gain.value = 0;
        s.connect(g).connect(this.sound); s.start(0, Math.random() * buffer.duration);
        this.layers.set(name, { g, s });
      }
      if (buffer !== undefined) continue;
      this.airs.set(name, null);
      void bakeSlowly(name).then((data) => {
        if (this.ctx !== ctx) return;
        const made = ctx.createBuffer(1, data.length, AIR_RATE);
        made.copyToChannel(data, 0);
        this.airs.set(name, made);
        this.breathe();
      });
    }
    for (const [name, { g, s }] of this.layers) {
      const to = (mix[name] ?? 0) * AIR * (name === 'wind' || name === 'soft' ? windy : 1);
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setTargetAtTime(to, ctx.currentTime, to ? 0.9 : 0.35);
      if (!to) { s.stop(ctx.currentTime + 2.5); this.layers.delete(name); }
    }
  }
  private bird(): void {
    const top = 2300 + Math.random() * 900, n = 2 + Math.floor(Math.random() * 3);
    this.vary(false, { pan: Math.random() * 1.6 - 0.8, far: 0.4 });
    for (let i = 0; i < n; i++) this.sweep(top * (1 + (i % 2) * 0.12), top * (0.82 + (i % 2) * 0.3), 0.09, 0.035, 'sine', i * 0.13);
    this.vary(false);
  }

  // The menus. The game's own sound is asleep while it is paused, so these have their own. It goes back to sleep after
  // every click: two that run at once are too much for a phone, and the sound breaks up
  private desk: AudioContext | null = null;
  private deskSleep = 0;
  click(kind: 'press' | 'back' = 'press'): void {
    try { this.desk ??= new AudioContext(wait()); } catch { return; }
    const ctx = this.desk, level = this.levels.sound * 0.7;
    clearTimeout(this.deskSleep);
    if (!level) return;
    void ctx.resume();
    this.deskSleep = window.setTimeout(() => void ctx.suspend(), 400);
    const knock = (at: number, from: number, gain: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.005 + at;
      o.type = 'triangle'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(from * 0.55, t + 0.05);
      g.gain.setValueAtTime(gain * level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.08);
    };
    if (kind === 'press') { knock(0, 430, 0.2); knock(0.045, 610, 0.1); } else { knock(0, 390, 0.17); knock(0.05, 270, 0.12); }
  }
}
