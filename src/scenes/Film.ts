export interface Cue { at: number; run: (() => void) & { line?: string } }

// each runs every frame, cues only once
export class Film {
  time = 0;
  // can't be skipped, except from the pause menu
  locked = false;
  // leaves the touch buttons on, for scenes where you walk
  steps = false;
  // time stops here until this is null again, but things keep moving
  hold: number | null = null;
  // gets the lines that nobody heard, because the film was skipped
  static onMissed: (line: string) => void = () => {};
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
  skip(): void {
    if (this.over) return;
    this.over = true;
    for (const { run } of this.cues) if (run.line) Film.onMissed(run.line);
    this.finish();
  }
}
// eases from 0 to 1
export const ramp = (t: number, from: number, to: number) => {
  const k = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
