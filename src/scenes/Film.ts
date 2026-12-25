export interface Cue { at: number; run: () => void }

/** A timed scene. `each` runs every frame, cues run once, and it can be skipped. */
export class Film {
  time = 0;
  /** Cannot be passed by pressing jump. The pause menu can still skip it. */
  locked = false;
  /** The player walks in this one, so a phone keeps its buttons. In all others they are put away. */
  steps = false;
  /** The scene waits here, still moving, until this is taken away. */
  hold: number | null = null;
  private cues: Cue[];
  private each: (t: number, secs: number) => void;
  private length: number;
  private finish: () => void;
  private over = false;
  constructor(length: number, cues: Cue[], each: (t: number, secs: number) => void, finish: () => void) {
    this.length = length;
    this.cues = [...cues].sort((a, b) => a.at - b.at);
    this.each = each;
    this.finish = finish;
  }
  update(secs: number): void {
    if (this.over) return;
    this.time = this.hold === null ? this.time + secs : Math.min(this.time + secs, Math.max(this.time, this.hold));
    while (this.cues.length && this.cues[0]!.at <= this.time) this.cues.shift()!.run();
    if (this.time >= this.length) { this.skip(); return; }
    this.each(this.time, secs);
  }
  skip(): void { if (!this.over) { this.over = true; this.finish(); } }
}
/** 0 before `from`, 1 after `to`, smooth between. */
export const ramp = (t: number, from: number, to: number) => {
  const k = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
