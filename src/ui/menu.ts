import { CARE } from '../content/care.ts';
import type { Harm } from '../content/history.ts';
import type { Settings } from '../core/save.ts';
import { canBuzz, canFill, fill, isFull, turned } from './phone.ts';

export interface Choice { label: string; main?: boolean; icon?: 'gear'; run: () => void }
interface Sign { kind?: 'pause'; heading: string; text?: string[]; note?: string; choices: Choice[]; settings?: { value: Settings; change: () => void }; back?: () => void }
// a line, whole or not, a heading, or a note on a scrap of paper
export type Told = { kind: 'chapter'; small: string; text: string } | { kind: 'line'; text: string; who?: string; harm?: Harm } | { kind: 'scrap'; text: string };
// how long to rest on a line before it comes back, in ms, by how far it has gone
const COMES_BACK = { 1: 800, 2: 1300, 3: 2000 };
type Kind = 'title' | 'sign' | 'care';
// same as sign-up in style.css, change both
const LEAVE = 320;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};
const GEAR = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="6" fill="none" stroke="currentColor" stroke-width="4.4"/><g stroke="currentColor" stroke-width="4.4" stroke-linecap="round"><path d="M0-9.4V9.4M-9.4 0H9.4M-6.6-6.6 6.6 6.6M-6.6 6.6 6.6-6.6" stroke-dasharray="2.2 14.4 2.2 0"/></g></svg>';
const BALLOON = '<svg class="balloon" viewBox="0 0 60 150" aria-hidden="true"><path d="M30 73q9 24 0 42t-2 34" fill="none" stroke="#fbe6c2" stroke-width="1.8"/><g class="head"><ellipse cx="30" cy="36" rx="26" ry="32" fill="#e5383b"/><path d="M30 66l-7 9h14z" fill="#e5383b"/><ellipse cx="19" cy="24" rx="5.5" ry="10" fill="#fff" opacity=".42" transform="rotate(24 19 24)"/></g></svg>';

export class Menu {
  private root: HTMLElement;
  private leaving = 0;
  onOpenChange: (open: boolean) => void = () => {};
  back: (() => void) | null = null;
  onPress: (kind: 'press' | 'back') => void = () => {};
  constructor(root: HTMLElement) {
    this.root = root;
    // before the button does its work, which may be to close the menu
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button, input[type=checkbox]');
      if (b && !b.classList.contains('lost')) this.onPress(b.hasAttribute('data-back') ? 'back' : 'press');
    }, true);
  }
  get open() { return !this.root.hidden; }

  private put(kind: Kind, box: HTMLElement, back: (() => void) | null = null): void {
    clearTimeout(this.leaving);
    this.leaving = 0;
    this.back = back;
    if (this.open && !this.root.inert && this.root.className !== kind) this.ghost(kind === 'title');
    this.root.className = `${kind}${kind === 'sign' && this.open && this.root.classList.contains('sign') ? ' still' : ''}`;
    this.root.inert = false;
    this.root.replaceChildren(box);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    this.onOpenChange(true);
    (box.querySelector<HTMLElement>('button.main') ?? box.querySelector('button'))?.focus({ preventScroll: true });
  }
  private ghost(above: boolean): void {
    if (this.root.classList.contains('sign') && !above) return;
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
  private row(choices: Choice[], back?: () => void): HTMLElement {
    const row = make('div', 'row');
    choices.forEach((c, i) => {
      const b = make('button', c.main ? 'main' : '', c.label);
      b.type = 'button';
      if (c.icon) b.insertAdjacentHTML('afterbegin', GEAR);
      b.style.setProperty('--i', String(i));
      if (back && c.run === back) b.dataset.back = '';
      b.onclick = c.run;
      row.append(b);
    });
    return row;
  }

  title(name: string[], tagline: string, by: string, choices: Choice[], again = false): void {
    const box = make('div', again ? 'again' : ''), h = make('h1');
    h.setAttribute('aria-label', name.join(' '));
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

  sign({ kind, heading, text = [], note, choices, settings, back }: Sign): void {
    const box = make('div', `board ${kind ?? ''}`.trim());
    box.append(make('h2', '', heading), ...text.map((t) => make('p', '', t)));
    if (settings) { const s = make('div', 'settings'); s.append(...settingsRows(settings.value, settings.change)); box.append(s); }
    if (note) box.append(make('p', 'note', note));
    box.append(this.row(choices, back));
    this.put('sign', box, back);
  }

  // Everything so far, oldest first, open at the end.
  history(told: Told[], foot: string, back: () => void): void {
    const box = make('div', 'board history'), log = make('div', 'log'), note = make('p', 'note', foot);
    log.tabIndex = 0;
    log.setAttribute('role', 'log');
    log.setAttribute('aria-label', 'History');
    if (!told.length) log.append(make('p', '', 'Nothing yet.'));
    for (const e of told) {
      if (e.kind === 'chapter') { const h = make('h3'); h.append(make('small', '', e.small), ' ', e.text); log.append(h); continue; }
      if (e.kind === 'scrap') { log.append(make('p', 'scrap', e.text)); continue; }
      const p = make('p');
      if (e.who) p.append(make('b', '', e.who));
      p.append(e.harm ? this.lost(e.text, e.harm, () => { note.textContent = 'You just have to give it a minute.'; }) : e.text);
      log.append(p);
    }
    box.append(make('h2', '', 'History'), log, note, this.row([{ label: 'Back', main: true, run: back }], back));
    this.put('sign', box, back);
    log.scrollTop = log.scrollHeight;
  }
  // rest on it and it comes back
  private lost(text: string, harm: Harm, found: () => void): HTMLElement {
    const b = make('button', 'lost'), was = (el: HTMLElement) => { el.ariaHidden = 'true'; return el; };
    b.type = 'button';
    if (harm.step === 1) {
      for (const part of harm.parts) {
        if (!part.lost) { b.append(part.text); continue; }
        if (part.lost === 'scribble') { b.append(...crossed(part.text)); continue; }
        const w = make('span', part.lost);
        if (part.as) w.append(was(make('span', 'was', part.as)));
        w.append(make('span', 'is', part.text));
        b.append(w);
      }
    } else if (harm.step === 2 && !harm.note) b.append(...crossed(text));
    else {
      const w = make('span', harm.step === 3 ? 'blank' : 'forgot');
      w.append(make('span', 'is', text));
      if (harm.step === 2) w.append(was(make('span', 'was', harm.note)));
      b.append(w);
    }
    b.ariaLabel = harm.step === 1 ? harm.parts.map((q) => (q.lost ? q.as ?? '...' : q.text)).join('') : harm.step === 3 ? 'an empty line' : harm.note ?? 'a line that is scribbled out';
    let timer = 0;
    const secs = COMES_BACK[harm.step];
    b.style.setProperty('--slow', `${secs}ms`);
    const wait = () => { clearTimeout(timer); b.classList.add('near'); timer = window.setTimeout(() => { b.classList.add('back'); b.ariaLabel = text; found(); }, secs); };
    const lose = () => { clearTimeout(timer); b.classList.remove('near'); };
    b.onpointerenter = b.onfocus = b.onclick = wait;
    b.onpointerleave = (e) => { if (e.pointerType === 'mouse') lose(); };
    b.onblur = lose;
    return b;
  }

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
  leave(then?: () => void): void {
    if (this.root.inert) return;
    this.root.inert = true;
    this.root.classList.add('leaving');
    if (then) this.leaving = window.setTimeout(() => { this.hide(); then(); }, LEAVE);
  }
  // as a share of the stage, 0 to 1
  balloon(): { x: number; y: number } {
    const b = this.root.querySelector('.balloon ellipse')?.getBoundingClientRect(), s = this.root.getBoundingClientRect();
    // the page is on its side on an upright phone
    if (b && s.width && turned()) return { x: (b.y + b.height / 2 - s.y) / s.height, y: 1 - (b.x + b.width / 2 - s.x) / s.width };
    return b && s.width ? { x: (b.x + b.width / 2 - s.x) / s.width, y: (b.y + b.height / 2 - s.y) / s.height } : { x: 0.5, y: 0.5 };
  }

  nav(action: string): void {
    if (this.root.inert) return;
    const log = this.root.querySelector('.log');
    if (log && (action === 'up' || action === 'down')) { log.scrollBy({ top: action === 'up' ? -90 : 90 }); return; }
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

// a few words at a time, so it still fits when the line wraps
function crossed(text: string): (HTMLElement | string)[] {
  const words = text.split(' '), out: (HTMLElement | string)[] = [];
  for (let i = 0; i < words.length; i += 3) {
    const some = words.slice(i, i + 3).join(' '), w = make('span', 'scribble');
    w.append(make('span', 'is', some), scribble(some));
    out.push(...(i ? [' '] : []), w);
  }
  return out;
}
// Crayon over some words, back and forth. The same words always get the same scribble.
function scribble(text: string): SVGSVGElement {
  let seed = [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7);
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), turns = Math.min(46, 6 + Math.round(text.length * 0.55));
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.ariaHidden = 'true';
  for (let pass = 0; pass < 2; pass++) {
    let d = `M${-1 + random() * 2} ${50 + random() * 20}`;
    for (let i = 1; i <= turns; i++) { const x = (i / turns) * 101 + (random() - 0.5) * 5, y = i % 2 ? random() * 24 - 4 : 80 + random() * 24; d += `Q${(x - 60 / turns + (random() - 0.5) * 4).toFixed(1)} ${(50 + (random() - 0.5) * 50).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d); path.setAttribute('pathLength', '1'); path.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(path);
  }
  return svg;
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
  // not saved, the browser only allows it after a press
  const full = make('input');
  full.type = 'checkbox'; full.id = 'full'; full.checked = isFull();
  full.onchange = () => void fill(full.checked).then(() => { full.checked = isFull(); });
  return [range('Music', 'music'), range('Sound', 'sound'), check('Slower game', 'slow'), check('Catch me on long climbs', 'net'), check('Less motion', 'reducedMotion'), check('Screen shake', 'shake'), ...(canBuzz() ? [check('Vibration', 'buzz')] : []), ...(canFill() ? [row('Full screen', full)] : [])];
}
