import { CARE } from '../content/care.ts';
import type { Settings } from '../core/save.ts';
import { canBuzz, canFill, fill, isFull, turned } from './phone.ts';

export interface Choice { label: string; main?: boolean; icon?: 'gear'; run: () => void }
interface Sign { heading: string; text?: string[]; note?: string; choices: Choice[]; settings?: { value: Settings; change: () => void }; back?: () => void }
type Kind = 'title' | 'sign' | 'care';
/** Long enough for a menu to leave. Keep it in step with `sign-up` in style.css. */
const LEAVE = 320;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};
const GEAR = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="6" fill="none" stroke="currentColor" stroke-width="4.4"/><g stroke="currentColor" stroke-width="4.4" stroke-linecap="round"><path d="M0-9.4V9.4M-9.4 0H9.4M-6.6-6.6 6.6 6.6M-6.6 6.6 6.6-6.6" stroke-dasharray="2.2 14.4 2.2 0"/></g></svg>';
const BALLOON = '<svg class="balloon" viewBox="0 0 60 150" aria-hidden="true"><path d="M30 73q9 24 0 42t-2 34" fill="none" stroke="#fbe6c2" stroke-width="1.8"/><g class="head"><ellipse cx="30" cy="36" rx="26" ry="32" fill="#e5383b"/><path d="M30 66l-7 9h14z" fill="#e5383b"/><ellipse cx="19" cy="24" rx="5.5" ry="10" fill="#fff" opacity=".42" transform="rotate(24 19 24)"/></g></svg>';

/** Menus are ordinary HTML, so they work with a keyboard, screen reader or gamepad. */
export class Menu {
  private root: HTMLElement;
  private leaving = 0;
  onOpenChange: (open: boolean) => void = () => {};
  /** What Escape does in this menu. */
  back: (() => void) | null = null;
  constructor(root: HTMLElement) { this.root = root; }
  get open() { return !this.root.hidden; }

  private put(kind: Kind, box: HTMLElement, back: (() => void) | null = null): void {
    clearTimeout(this.leaving);
    this.leaving = 0;
    this.back = back;
    if (this.open && !this.root.inert && this.root.className !== kind) this.ghost(kind === 'title');
    // Going from one sign to another must not bring the dark in again.
    this.root.className = `${kind}${kind === 'sign' && this.open && this.root.classList.contains('sign') ? ' still' : ''}`;
    this.root.inert = false;
    this.root.replaceChildren(box);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    this.onOpenChange(true);
    (box.querySelector<HTMLElement>('button.main') ?? box.querySelector('button'))?.focus({ preventScroll: true });
  }
  /** Leaves a picture of the old menu behind for a moment, so that nothing disappears at once. */
  private ghost(above: boolean): void {
    if (this.root.classList.contains('sign') && !above) return; // From sign to sign, the board stays.
    const old = this.root.cloneNode(true) as HTMLElement;
    old.removeAttribute('id');
    old.classList.add('ghost');
    if (old.classList.contains('sign')) old.classList.add('leaving');
    old.classList.remove('still');
    old.inert = true;
    old.ariaHidden = 'true';
    if (above) this.root.after(old); else this.root.before(old);
    window.setTimeout(() => old.remove(), LEAVE);
  }
  private row(choices: Choice[]): HTMLElement {
    const row = make('div', 'row');
    choices.forEach((c, i) => {
      const b = make('button', c.main ? 'main' : '', c.label);
      b.type = 'button';
      if (c.icon) b.insertAdjacentHTML('afterbegin', GEAR);
      b.style.setProperty('--i', String(i));
      b.onclick = c.run;
      row.append(b);
    });
    return row;
  }

  /** The first screen. `again` leaves out the big entrance. */
  title(name: string[], tagline: string, by: string, choices: Choice[], again = false): void {
    const box = make('div', again ? 'again' : ''), h = make('h1');
    h.setAttribute('aria-label', name.join(' '));
    // Every letter can move by itself. Words stay together, and each line is spread from its own middle.
    let i = 0;
    name.forEach((text, n) => {
      if (n) h.append(make('br'));
      const middle = (text.length - 1) / 2;
      let at = 0;
      for (const word of text.split(' ')) {
        const w = make('span', 'word');
        w.ariaHidden = 'true';
        for (const letter of word) {
          const s = make('span', 'letter', letter);
          s.style.setProperty('--i', String(i++));
          s.style.setProperty('--away', ((at++ - middle) / middle).toFixed(2));
          s.style.setProperty('--row', n ? '1' : '-1');
          w.append(s);
        }
        at++;
        h.append(w, ' ');
      }
    });
    h.lastElementChild!.insertAdjacentHTML('beforeend', BALLOON);
    box.append(h, make('p', 'tagline', tagline), this.row(choices));
    const foot = make('p', 'by');
    foot.append('Made by ', make('b', '', by));
    box.append(foot);
    this.put('title', box);
  }

  /** A painted sign that drops in on its ropes. */
  sign({ heading, text = [], note, choices, settings, back }: Sign): void {
    const box = make('div', 'board');
    box.append(make('h2', '', heading), ...text.map((t) => make('p', '', t)));
    if (settings) { const s = make('div', 'settings'); s.append(...settingsRows(settings.value, settings.change)); box.append(s); }
    if (note) box.append(make('p', 'note', note));
    box.append(this.row(choices));
    this.put('sign', box, back);
  }

  /** What dementia is, how to visit somebody, and where to find help. It stays until the player is done. */
  care(done: () => void): void {
    const box = make('div');
    box.append(make('h2', '', CARE.heading));
    for (const { title, text } of CARE.parts) {
      const part = make('section');
      part.append(make('h3', '', title), ...(text.length > 1 ? [list(text)] : text.map((t) => make('p', '', t))));
      box.append(part);
    }
    const links = make('nav');
    for (const { label, url } of CARE.links) { const a = make('a', '', label); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a); }
    box.append(links, this.row([{ label: 'Back to the title', main: true, run: done }]));
    this.put('care', box);
  }

  hide(): void { clearTimeout(this.leaving); this.leaving = 0; this.back = null; this.root.hidden = true; this.root.replaceChildren(); this.onOpenChange(false); }
  /** Plays the menu's way out. With `then`, it closes and goes on. Without, it waits to be hidden. */
  leave(then?: () => void): void {
    if (this.root.inert) return;
    this.root.inert = true;
    this.root.classList.add('leaving');
    if (then) this.leaving = window.setTimeout(() => { this.hide(); then(); }, LEAVE);
  }
  /** Where the title's balloon is, as shares of the width and height of the stage. */
  balloon(): { x: number; y: number } {
    const b = this.root.querySelector('.balloon ellipse')?.getBoundingClientRect(), s = this.root.getBoundingClientRect();
    // On an upright phone the page lies on its side, and the browser measures it that way.
    if (b && s.width && turned()) return { x: (b.y + b.height / 2 - s.y) / s.height, y: 1 - (b.x + b.width / 2 - s.x) / s.width };
    return b && s.width ? { x: (b.x + b.width / 2 - s.x) / s.width, y: (b.y + b.height / 2 - s.y) / s.height } : { x: 0.5, y: 0.5 };
  }

  /** Gamepad navigation. */
  nav(action: string): void {
    if (this.root.inert) return;
    const items = [...this.root.querySelectorAll<HTMLElement>('button, input, a')];
    const now = document.activeElement as HTMLElement;
    const i = items.indexOf(now);
    const step = action === 'down' || action === 'right' ? 1 : -1;
    if (now instanceof HTMLInputElement && now.type === 'range' && (action === 'left' || action === 'right')) {
      now.valueAsNumber += step * 0.1;
      now.dispatchEvent(new Event('input'));
    } else if (action === 'ok') now.click();
    else if (action !== 'back') items[(i + step + items.length) % items.length]?.focus();
  }
}

const list = (items: string[]) => { const ul = make('ul'); for (const t of items) ul.append(make('li', '', t)); return ul; };
function settingsRows(s: Settings, change: () => void): HTMLElement[] {
  const row = (name: string, input: HTMLInputElement) => { const l = make('label'); l.append(name, input); return l; };
  const check = (name: string, key: 'slow' | 'reducedMotion' | 'shake' | 'buzz' | 'net') => {
    const i = make('input');
    i.type = 'checkbox'; i.checked = s[key];
    i.onchange = () => { s[key] = i.checked; change(); };
    return row(name, i);
  };
  const range = (name: string, key: 'music' | 'sound') => {
    const i = make('input'), fill = () => i.style.setProperty('--fill', `${i.valueAsNumber * 100}%`);
    i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.1'; i.value = String(s[key]);
    fill();
    i.oninput = () => { s[key] = i.valueAsNumber; fill(); change(); };
    return row(name, i);
  };
  // Not saved: a browser only fills the screen after a press.
  const full = make('input');
  full.type = 'checkbox'; full.id = 'full'; full.checked = isFull();
  full.onchange = () => void fill(full.checked).then(() => { full.checked = isFull(); });
  return [range('Music', 'music'), range('Sound', 'sound'), check('Slower game', 'slow'), check('Catch me on long climbs', 'net'), check('Less motion', 'reducedMotion'), check('Screen shake', 'shake'), ...(canBuzz() ? [check('Vibration', 'buzz')] : []), ...(canFill() ? [row('Full screen', full)] : [])];
}
