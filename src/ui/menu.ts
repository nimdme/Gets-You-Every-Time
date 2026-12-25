import type { Settings } from '../core/save.ts';

interface Choice { label: string; main?: boolean; run: () => void }
type Kind = 'title' | 'card' | 'pause';

/** Menus are ordinary HTML, so they work with a keyboard, screen reader or gamepad. */
export class Menu {
  private root: HTMLElement;
  onOpenChange: (open: boolean) => void = () => {};
  constructor(root: HTMLElement) { this.root = root; }
  get open() { return !this.root.hidden; }

  show(kind: Kind, heading: string, text: string[], choices: Choice[], settings?: { value: Settings; change: () => void }): void {
    const box = document.createElement('div');
    const h = document.createElement(kind === 'title' ? 'h1' : 'h2');
    h.textContent = heading;
    box.append(h);
    for (const t of text) { const p = document.createElement('p'); p.textContent = t; box.append(p); }
    if (settings) box.append(...settingsRows(settings.value, settings.change));
    const row = document.createElement('div');
    row.className = 'row';
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.label;
      if (c.main) b.className = 'main';
      b.onclick = c.run;
      row.append(b);
    }
    box.append(row);
    this.root.className = kind;
    this.root.replaceChildren(box);
    this.root.hidden = false;
    this.onOpenChange(true);
    row.querySelector('button')?.focus({ preventScroll: true });
  }
  hide(): void { this.root.hidden = true; this.root.replaceChildren(); this.onOpenChange(false); }

  /** Gamepad navigation. */
  nav(action: string): void {
    const items = [...this.root.querySelectorAll<HTMLElement>('button, input')];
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

function settingsRows(s: Settings, change: () => void): HTMLElement[] {
  const row = (name: string, input: HTMLInputElement) => {
    const l = document.createElement('label');
    l.append(name, input);
    return l;
  };
  const check = (name: string, key: 'slow' | 'reducedMotion' | 'shake' | 'net') => {
    const i = document.createElement('input');
    i.type = 'checkbox'; i.checked = s[key];
    i.onchange = () => { s[key] = i.checked; change(); };
    return row(name, i);
  };
  const range = (name: string, key: 'music' | 'sound') => {
    const i = document.createElement('input');
    i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.1'; i.value = String(s[key]);
    i.oninput = () => { s[key] = i.valueAsNumber; change(); };
    return row(name, i);
  };
  return [range('Music', 'music'), range('Sound', 'sound'), check('Slower game', 'slow'), check('Catch me on long climbs', 'net'), check('Less motion', 'reducedMotion'), check('Screen shake', 'shake')];
}
