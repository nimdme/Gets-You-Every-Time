import { Spring } from './Spring.ts';

// Something that hangs: it swings when he brushes past, and leans in the wind. Only for show.
export interface Passer { x: number; y: number; vx: number; vy: number }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Sway {
  private spring: Spring;
  private reach: number;
  constructor(reach = 60, pull = 48, loss = 3.2) { this.reach = reach; this.spring = new Spring(pull, loss); }
  // x, y: where it hangs. wind: -1 to 1. Returns how far it is turned, in radians
  update(secs: number, x: number, y: number, by: Passer, wind: number, calm: boolean): number {
    const near = Math.max(0, 1 - Math.hypot(by.x - x, (by.y - y) * 0.7) / this.reach);
    // something that hangs swings the way the air is pushed, and more if he jumps by
    const push = near * (clamp(by.vx / 205, -1.3, 1.3) * (0.34 + Math.min(0.2, Math.abs(by.vy) / 2200)));
    return this.spring.run(-push - wind * 0.3, secs) * (calm ? 0.2 : 1);
  }
}
