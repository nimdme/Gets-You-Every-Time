import { KEEP, LINES, SNAP, type LineId } from '../content/story.ts';

/** Seconds a line stays up: long enough to read without hurrying. */
export const readTime = (id: LineId): number => 1.8 + LINES[id].text.length * 0.055;

/**
 * Shows one line at a time. Lines the story depends on (`KEEP`) are never cut short:
 * others wait for them, or are left out. Tips and jokes may give way to newer ones.
 */
export class Captions {
  private el: HTMLElement;
  private left = 0;
  private now: LineId | null = null;
  private queue: LineId[] = [];
  /** Shows who is speaking. SPOILER: only after the story has been finished once, and in its ending. */
  names = false;
  /** The last thing said. The pause menu repeats it, for anyone who was busy jumping. */
  last = '';
  constructor(el: HTMLElement) { this.el = el; }
  /** Shows a line at once, whatever else is up. For scenes that keep their own time. */
  say(id: LineId): void { this.queue = []; this.show(id); }
  /** Says a line when there is room for it. False if it was left out, so it may be said another time. */
  offer(id: LineId, wait = false): boolean {
    if (!this.now) this.show(id);
    else if (KEEP.has(this.now)) {
      if (!wait && !KEEP.has(id)) return false;
      this.queue.push(id);
    } else if (wait) this.queue.push(id);
    else if (KEEP.has(id) || SNAP.has(id) || this.left < readTime(this.now) * 0.4) this.show(id);
    else return false;
    return true;
  }
  /** The room is over. Tips stop here, but anything that matters is still said. */
  settle(): void {
    this.queue = this.queue.filter((id) => KEEP.has(id));
    if (this.now && !KEEP.has(this.now)) this.next();
  }
  /** Something that matters is being said, or is about to be. */
  get keeping() { return (!!this.now && KEEP.has(this.now)) || this.queue.some((id) => KEEP.has(id)); }
  private next(): void {
    const id = this.queue.shift();
    if (id) this.show(id); else this.clear();
  }
  private show(id: LineId): void {
    const { text, speaker } = LINES[id];
    this.now = id;
    this.el.textContent = this.last = text;
    if (this.names) {
      const who = document.createElement('b');
      who.textContent = speaker === 'wren' ? 'Wren' : 'Tomas';
      this.el.prepend(who);
    }
    this.el.classList.add('on');
    this.left = readTime(id);
  }
  get busy() { return !!this.now; }
  tick(secs: number): void { if (this.now && (this.left -= secs) <= 0) this.next(); }
  clear(): void { this.left = 0; this.now = null; this.queue = []; this.el.classList.remove('on'); }
}
