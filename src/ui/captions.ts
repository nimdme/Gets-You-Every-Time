import { KEEP, LINES, SNAP, type LineId } from '../content/story.ts';

// seconds
export const readTime = (id: LineId): number => 1.8 + LINES[id].text.length * 0.055;

// One line at a time. Lines in KEEP never get cut off, the rest wait or get dropped.
export class Captions {
  private el: HTMLElement;
  private left = 0;
  private now: LineId | null = null;
  private queue: LineId[] = [];
  // only in the ending or on a second playthrough, it's a spoiler
  names = false;
  last = '';
  onShow: (id: LineId) => void = () => {};
  constructor(el: HTMLElement) { this.el = el; }
  say(id: LineId): void { this.queue = []; this.show(id); }
  // the same, for a film. If the film is skipped, the line still goes into the history
  cue(id: LineId): (() => void) & { line: string } { return Object.assign(() => this.say(id), { line: id }); }
  // false if there was no room for it, so you can try again later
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
  settle(): void {
    this.queue = this.queue.filter((id) => KEEP.has(id));
    if (this.now && !KEEP.has(this.now)) this.next();
  }
  get keeping() { return (!!this.now && KEEP.has(this.now)) || this.queue.some((id) => KEEP.has(id)); }
  next(): void {
    const id = this.queue.shift();
    if (id) this.show(id); else this.clear();
  }
  private show(id: LineId): void {
    const { text, speaker } = LINES[id];
    this.now = id;
    this.onShow(id);
    this.el.textContent = this.last = text;
    if (this.names) {
      const who = document.createElement('b');
      who.textContent = speaker === 'wren' ? 'Wren' : 'Tomas';
      this.el.prepend(who);
    }
    this.el.classList.add('on');
    this.left = readTime(id);
  }
  saying(id: LineId): boolean { return this.now === id; }
  get busy() { return !!this.now; }
  tick(secs: number): void { if (this.now && (this.left -= secs) <= 0) this.next(); }
  clear(): void { this.left = 0; this.now = null; this.queue = []; this.el.classList.remove('on'); }
}
