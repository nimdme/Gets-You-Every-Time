import { arrange, BEATS, chordAt, ECHO, PACE, returning, shade, TUNE, type Note } from './score.ts';
import { echo, hz, sing } from './voices.ts';

/**
 * `clock`: only a clock ticks. `hush`: the accompaniment alone, far off. `tune`: all of it.
 * `found`: the melody alone. `record`: the recording over the credits, and nothing else.
 */
export type Mood = 'clock' | 'hush' | 'tune' | 'found' | 'record';
const LEVEL: Record<Mood, number> = { clock: 0, hush: 0.55, tune: 1, found: 0.9, record: 0 };
/** "Bittersweet" by Kevin MacLeod, CC BY 4.0. It must stay credited in the credits and the README. */
const RECORDING = new URL('./bittersweet.mp3', import.meta.url).href;
const RECORD_LEVEL = 1;

/** All sound except the recording is generated. The music itself is written in score.ts. */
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
  private wet!: GainNode;
  /** Louder the higher the player climbs. */
  private high!: GainNode;
  private height = 1;
  private record: HTMLAudioElement | null = null;
  private recordLevel!: GainNode;
  private recordStop = 0;
  private tune!: GainNode;
  private lastChime = 0;
  private next: number | null = null;
  private levels = { music: 0.6, sound: 0.8 };

  /** Browsers only allow sound after the player presses something. */
  start(): void {
    if (this.ctx) { this.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const out = this.ctx.createDynamicsCompressor();
    out.connect(this.ctx.destination);
    this.music = this.ctx.createGain(); this.music.connect(out);
    this.tune = this.ctx.createGain(); this.tune.gain.value = 0; this.tune.connect(this.music);
    this.high = this.ctx.createGain(); this.high.connect(this.tune);
    this.wet = this.ctx.createGain(); this.wet.gain.value = ECHO[1]!; this.tune.connect(this.wet).connect(echo(this.ctx)).connect(this.music);
    this.recordLevel = this.ctx.createGain(); this.recordLevel.gain.value = 0; this.recordLevel.connect(this.music);
    this.sound = this.ctx.createGain(); this.sound.connect(out);
    this.setLevels(this.levels.music, this.levels.sound);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.nextAt = this.ctx.currentTime + 0.3;
    this.timer = window.setInterval(() => this.schedule(), 80);
  }
  setLevels(music: number, sound: number): void {
    this.levels = { music, sound };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.5;
    this.sound.gain.value = sound * 0.7;
  }
  suspend(): void { void this.ctx?.suspend(); this.record?.pause(); }
  resume(): void { void this.ctx?.resume(); if (this.mood === 'record') void this.record?.play().catch(() => {}); }
  stop(): void { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }

  private schedule(): void {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    const sounding = LEVEL[this.mood] > 0 || this.tune.gain.value > 0.02;
    while (this.nextAt < ctx.currentTime + 0.25) {
      const b = this.beat % BEATS;
      if (b % 3 === 0 && this.next !== null) {
        this.playing = this.next;
        this.next = null;
        this.wet.gain.setTargetAtTime(ECHO[this.playing]!, this.nextAt, 0.6);
        this.notes = [];
      }
      if (b === 0 || !this.notes.length) this.notes = arrange(this.playing, Math.floor(this.beat / BEATS));
      const pace = this.mood === 'found' ? 0.62 : PACE[this.playing]!;
      if (sounding) for (const n of this.mood === 'found' ? returning() : this.notes) {
        if (Math.floor(n.at) !== b || (this.mood === 'hush' && n.tune)) continue;
        sing(ctx, n.high ? this.high : this.tune, n.voice, n.midi, this.nextAt + (n.at - b) * pace, n.len * pace, n.gain);
      }
      // A wall clock and, now and then, a distant trolley. They do not belong at a carnival.
      // They keep the waltz's time, and the trolley only passes when the tune is not playing.
      if (b % 3 === 0 && this.mood !== 'record') this.hiss(this.nextAt, 0.02, 3400, 0.03, this.music);
      if ((this.mood === 'clock' || this.mood === 'hush') && b === 31) for (let i = 0; i < 9; i++) this.hiss(this.nextAt + i * 0.13, 0.05, 700 + (i % 3) * 240, 0.05, this.music);
      this.nextAt += pace;
      this.beat++;
    }
  }
  private hiss(at: number, len: number, freq: number, gain: number, out: GainNode): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.5;
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.5, len + 0.05);
  }
  private sweep(from: number, to: number, len: number, gain: number, type: OscillatorType = 'sine', wait = 0): void {
    const ctx = this.ctx!, at = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.sound); o.start(at); o.stop(at + len);
  }
  /** Changes to a chapter's version of the tune at the start of a bar, never in the middle of one. */
  chapter(n: number): void { this.next = n; }
  /** The only way the music changes. It always fades, so two moods never play over each other. */
  setMood(mood: Mood): void {
    if ((this.mood === 'clock' || mood === 'found' || this.mood === 'record') && mood !== this.mood) this.beat = 0;
    if (this.mood === 'record' && mood !== 'record') this.endRecord(1.2);
    if (mood === 'record' && this.mood !== 'record') this.startRecord();
    this.mood = mood;
    this.level(LEVEL[mood], mood === 'tune' ? 0.5 : 0.9);
  }
  /** In a climb, how far up the player is, from 0 to 1. The music thins out again when they fall. */
  climb(height: number): void {
    if (Math.abs(height - this.height) < 0.03) return;
    const falling = height < this.height;
    this.height = height;
    if (this.ctx) this.high.gain.setTargetAtTime(height, this.ctx.currentTime, falling ? 0.25 : 1.2);
  }
  /** Starts loading the recording, so it is ready when the credits need it. */
  prepare(): void {
    if (this.record || !this.ctx) return;
    const el = (this.record = new window.Audio());
    el.preload = 'auto';
    el.src = RECORDING;
    this.ctx.createMediaElementSource(el).connect(this.recordLevel);
  }
  private startRecord(): void {
    this.prepare();
    if (!this.record || !this.ctx) return;
    clearTimeout(this.recordStop);
    this.record.currentTime = 0;
    this.fadeRecord(RECORD_LEVEL, 0.5);
    // If it cannot be played, the waltz takes its place.
    this.record.play().catch(() => { if (this.mood === 'record' && this.ctx?.state === 'running') this.setMood('tune'); });
  }
  /** Lets the recording fade away over about `secs` seconds. */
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
  /** Lets a big sound through by dipping the tune under it. */
  private duck(): void {
    if (this.mood !== 'tune' || !this.ctx) return;
    this.level(0.45, 0.04);
    this.tune.gain.setTargetAtTime(1, this.ctx.currentTime + 0.45, 0.5);
  }
  /** Notes of the chord that is sounding now, from low to high. */
  private chord(): number[] {
    if (this.mood === 'clock') return [72, 76, 79, 84, 88, 91].map((m) => shade(this.playing, m));
    const [root, third, fifth] = chordAt(this.playing, Math.floor(((this.beat + BEATS - 1) % BEATS) / 3)), up = root > 54 ? 12 : 24;
    return [root, third, fifth, root + 12, third + 12, fifth + 12].map((m) => m + up);
  }
  /** One bright note. With music playing, it waits for the beat and stays in the chord. */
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
  /** SPOILER: in the ending he hums the start of the tune and loses it, and Wren finishes it for him. */
  hum(): void {
    if (this.ctx?.state !== 'running') return;
    const ctx = this.ctx, start = ctx.currentTime + 0.1, pace = 0.52;
    for (const [at, midi, len] of TUNE) {
      if (at > 23) break;
      if (at > 14) { 
        // Something warm comes in under the last notes.
        const t = start + 2.6 + at * pace;
        sing(ctx, this.music, 'box', midi, t, len * pace, 0.3);
        if (at === 18 || at === 21) for (const m of chordAt(5, at / 3)) sing(ctx, this.music, 'strings', m, t, (at === 21 ? 6 : 3) * pace, 0.05);
        continue;
      }
      const o = ctx.createOscillator(), low = ctx.createOscillator(), wave = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      const t = start + at * pace, end = t + len * pace * 0.94;
      o.type = 'triangle'; low.type = 'sine'; o.frequency.value = low.frequency.value = hz(midi - 24); f.type = 'lowpass'; f.frequency.value = 520;
      wave.frequency.value = 4.6; depth.gain.value = 2.2; wave.connect(depth); depth.connect(o.frequency); depth.connect(low.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t + 0.1); g.gain.setValueAtTime(0.4, Math.max(t + 0.1, end - 0.14)); g.gain.linearRampToValueAtTime(0.0001, end);
      for (const v of [o, low, wave]) { v.start(t); v.stop(end); }
      o.connect(f); low.connect(f); f.connect(g).connect(this.sound);
    }
  }
  play(name: 'wind' | 'caught' | 'tumble' | 'crayon' | 'rain' | 'whistle' | 'burst' | 'paper' | 'pop' | 'bell' | 'quack' | 'splash' | 'glide' | 'lantern' | 'bench' | 'crash' | 'door' | 'curtain' | 'jump' | 'land' | 'drop' | 'slide' | 'fall' | 'spring' | 'shove' | 'balloon' | 'done'): void {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime, notes = this.chord();
    if (['done', 'bell', 'burst', 'crash', 'shove'].includes(name)) this.duck();
    switch (name) {
      case 'crayon': this.hiss(now, 0.07 + Math.random() * 0.08, 2300 + Math.random() * 900, 0.16, this.sound); break;
      case 'wind': this.hiss(now, 1.5, 420, 0.7, this.sound); break;
      case 'caught': this.hiss(now, 0.1, 380, 0.5, this.sound); this.sweep(hz(notes[0]! - 12), hz(notes[0]! - 12), 0.8, 0.16); break;
      case 'tumble': this.sweep(80, 32, 0.7, 0.7, 'triangle'); break;
      case 'rain': this.hiss(now, 0.5, 1500, 0.09, this.sound); break;
      case 'whistle': this.sweep(480, 1500, 0.55, 0.035); break;
      case 'burst': this.sweep(90, 40, 0.5, 0.3, 'triangle'); for (let i = 0; i < 7; i++) this.hiss(now + 0.05 + i * 0.06, 0.05, 3000 + i * 300, 0.16, this.sound); break;
      case 'paper': this.hiss(now, 0.16, 1100, 0.3, this.sound); break;
      case 'pop': this.sweep(520, 110, 0.09, 0.45, 'triangle'); this.hiss(now, 0.05, 1700, 0.9, this.sound); break;
      case 'bell': [notes[3]!, notes[4]!, notes[5]!].forEach((m) => this.sweep(hz(m), hz(m), 1.5, 0.11, 'sine', 0.28)); break;
      case 'quack': this.sweep(420, 250, 0.13, 0.1, 'sawtooth'); break;
      case 'splash': this.hiss(now, 0.4, 700, 0.8, this.sound); break;
      case 'glide': this.hiss(now, 0.35, 650, 0.35, this.sound); break;
      case 'lantern': [notes[1]!, notes[2]!, notes[3]!].forEach((m, i) => this.sweep(hz(m), hz(m), 0.45, 0.16, 'sine', i * 0.06)); break;
      case 'bench': this.sweep(hz(notes[0]!), hz(notes[0]!), 0.6, 0.14); this.sweep(hz(notes[1]!), hz(notes[1]!), 0.7, 0.12, 'sine', 0.12); break;
      case 'crash': this.sweep(120, 38, 0.4, 0.7, 'triangle'); this.hiss(now, 0.25, 320, 1, this.sound); break;
      case 'door': this.sweep(95, 130, 1.1, 0.07, 'sawtooth'); this.hiss(now, 0.9, 240, 0.3, this.sound); break;
      case 'curtain': this.hiss(now, 0.55, 900, 0.3, this.sound); break;
      case 'jump': this.sweep(230, 390, 0.12, 0.18); break;
      case 'land': this.hiss(now, 0.07, 260, 0.5, this.sound); break;
      case 'drop': this.sweep(190, 55, 0.25, 0.4, 'triangle'); this.hiss(now, 0.12, 900, 0.5, this.sound); break;
      case 'slide': this.hiss(now, 0.28, 480, 0.6, this.sound); break;
      case 'fall': this.sweep(620, 150, 0.4, 0.2); break;
      case 'spring': this.sweep(140, 720, 0.3, 0.3, 'triangle'); break;
      case 'shove': this.sweep(170, 60, 0.18, 0.6, 'square'); this.hiss(now, 0.1, 1400, 0.8, this.sound); break;
      case 'balloon': this.sweep(700, 1100, 0.16, 0.12); break;
      case 'done': notes.slice(0, 4).forEach((m, i) => this.sweep(hz(m), hz(m), 0.5, 0.16, 'sine', i * 0.09)); break;
    }
  }
}
