const WINDOW = 90;
/** Milliseconds. Slower than about 45 frames a second. */
const SLOW = 22;

/**
 * Watches how long frames take, and says when to draw fewer pixels.
 * It goes down one level at a time, and never flickers back up, with one exception: if a level did not help,
 * the pixels were not the trouble (a phone saving its battery stops at 30 frames), so it is undone and left alone.
 */
export class Pace {
  private readonly levels: number[];
  private at = 0;
  private times: number[] = [];
  private slow = 0;
  /** The usual frame before the last change, while it is still being judged. */
  private before = 0;
  private done = false;
  /** From the sharpest to the lightest. */
  constructor(levels: number[]) { this.levels = levels; }
  /** Takes the length of one frame. Returns the new level if it should change. */
  frame(ms: number): number | null {
    if (this.done || this.levels.length < 2) return null;
    if (ms > 250) { this.times = []; return null; } // The page was hidden, or something was loading.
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
