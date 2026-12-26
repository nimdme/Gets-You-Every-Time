const WINDOW = 90;
// ms, so roughly 45 fps
const SLOW = 22;

// Lowers the resolution if the game can't keep up.
// Some phones cap themselves at 30 fps to save battery, and fewer pixels won't fix that.
// So if a step doesn't help, undo it and stop trying.
export class Pace {
  private readonly levels: number[];
  private at = 0;
  private times: number[] = [];
  private slow = 0;
  private before = 0;
  private done = false;
  // sharpest first
  constructor(levels: number[]) { this.levels = levels; }
  // returns the new level when it needs to change
  frame(ms: number): number | null {
    if (this.done || this.levels.length < 2) return null;
    if (ms > 250) { this.times = []; return null; } // tab was hidden, or something was loading
    if (this.times.push(ms) < WINDOW) return null;
    const usual = this.times.sort((a, b) => a - b)[WINDOW >> 1]!;
    this.times = [];
    if (this.before) {
      const helped = usual < this.before * 0.9;
      this.before = 0;
      if (!helped) { this.done = true; return this.levels[--this.at]!; }
    }
    this.slow = usual > SLOW ? this.slow + 1 : 0;
    if (this.slow < 2 || this.at === this.levels.length - 1) return null;
    this.slow = 0;
    this.before = usual;
    return this.levels[++this.at]!;
  }
}
