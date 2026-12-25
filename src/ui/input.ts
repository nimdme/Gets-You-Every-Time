import type { Input } from '../core/types.ts';

const KEYS: Record<string, keyof Input> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyZ: 'jump',
};

/** Combines keyboard, touch buttons and gamepad into one set of held inputs. */
export class Controls {
  private keys = new Set<string>();
  private touch = new Map<number, keyof Input>();
  private padPrev = new Set<string>();
  onPause = () => {};
  /** E, or the top button of a gamepad: moves a story scene along. */
  onSkip = () => {};
  onMenu: (action: 'up' | 'down' | 'left' | 'right' | 'ok' | 'back') => void = () => {};
  /** While a menu is open, keys belong to the menu. */
  menuOpen = false;

  private readonly buttons: HTMLElement;
  constructor(touchRoot: HTMLElement) {
    this.buttons = touchRoot;
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || (e.code === 'KeyP' && !this.menuOpen)) { e.preventDefault(); if (!e.repeat) this.onPause(); return; }
      if (this.menuOpen) return;
      if (e.code === 'KeyE' && !e.repeat) this.onSkip();
      if (KEYS[e.code]) { e.preventDefault(); this.keys.add(e.code); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    const at = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset.input as keyof Input | undefined;
    const update = (e: PointerEvent) => {
      const b = at(e), was = this.touch.get(e.pointerId);
      // A thumb that slips off a button still holds it. It can slide between left and right, but not to jump.
      if (b && (!was || (b !== 'jump' && was !== 'jump'))) this.touch.set(e.pointerId, b);
      this.paint(touchRoot);
    };
    touchRoot.addEventListener('pointerdown', (e) => {
      if (!at(e)) return;
      e.preventDefault();
      const el = e.target as HTMLElement;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      update(e);
    });
    // Sliding a thumb between left and right should just work.
    addEventListener('pointermove', (e) => { if (this.touch.has(e.pointerId)) update(e); });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      addEventListener(end, (e) => { this.touch.delete(e.pointerId); this.paint(touchRoot); });
    }
    touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private paint(root: HTMLElement) {
    const held = new Set(this.touch.values());
    for (const b of root.querySelectorAll<HTMLElement>('[data-input]')) b.classList.toggle('held', held.has(b.dataset.input as keyof Input));
  }
  release(): void { this.keys.clear(); this.touch.clear(); this.paint(this.buttons); }

  /** Call once per frame. */
  read(): Input {
    const out: Input = { left: false, right: false, jump: false };
    for (const k of this.keys) out[KEYS[k]!] = true;
    for (const t of this.touch.values()) out[t] = true;
    const pad = navigator.getGamepads?.().find((g) => g?.connected);
    const now = new Set<string>();
    if (pad) {
      const b = (i: number) => pad.buttons[i]?.pressed ?? false;
      const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
      if (b(14) || x < -0.4) now.add('left');
      if (b(15) || x > 0.4) now.add('right');
      if (b(12) || y < -0.6) now.add('up');
      if (b(13) || y > 0.6) now.add('down');
      if (b(0)) now.add('ok');
      if (b(1)) now.add('back');
      if (b(9)) now.add('start');
      if (b(3)) now.add('skip');
      const fresh = [...now].filter((n) => !this.padPrev.has(n));
      if (fresh.includes('start')) this.onPause();
      else if (this.menuOpen) for (const f of fresh) this.onMenu(f as 'ok');
      else { if (fresh.includes('skip')) this.onSkip(); out.left ||= now.has('left'); out.right ||= now.has('right'); out.jump ||= now.has('ok'); }
    }
    this.padPrev = now;
    return this.menuOpen ? { left: false, right: false, jump: false } : out;
  }
}
