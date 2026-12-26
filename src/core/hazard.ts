import type { Hazard } from './types.ts';

// Everything that knocks him over, worked out from the time alone, so replays stay exact. In tiles and seconds.
export interface Spot { x: number; y: number; w: number; h: number; /** a swing, in radians from straight down */ angle: number; /** 0 to 1 through one go */ k: number; hurts: boolean }

/** how long one go takes. Nails stay up */
export const lasts = (h: Hazard) => (h.look === 'nails' ? Infinity : h.look === 'dark' ? h.secs + 1.1 : h.secs);
/** seconds a word hangs in the air before it drops */
const HANG = 0.4;
/** how far you can be from a lamp and still know where you are */
export const LAMP = 2.3;

/** age: seconds since it set off, or null while it waits */
export function spotOf(h: Hazard, since: number | null): Spot | null {
  // drawing looks a little back in time, to before it set off
  const age = since === null ? null : Math.max(0, since);
  const w = h.w ?? 1, high = h.h ?? 1, on = age !== null && age <= lasts(h);
  switch (h.look) {
    case 'nails': {
      const up = !h.waits ? 1 : on ? Math.min(1, age! / 0.1) : 0;
      return up ? { x: h.x + 0.12, y: h.down ? h.y + 0.25 : h.y - 0.5 * up, w: w - 0.24, h: 0.5 * up, angle: 0, k: up, hurts: up > 0.6 } : null;
    }
    case 'mallet': case 'pendulum': {
      const { r = 4, arc = 1.1 } = h, k = on ? age! / h.secs : 0, angle = arc * Math.cos(2 * Math.PI * k), size = h.look === 'mallet' ? 0.55 : 0.5;
      return { x: h.x + Math.sin(angle) * r - size, y: h.y + Math.cos(angle) * r - size, w: size * 2, h: size * 2, angle, k, hurts: on };
    }
    case 'ball': case 'word': {
      if (!on) return null;
      // a word that drops hangs there shaking first, so you can see what is coming
      const k = age! / h.secs, drops = h.look === 'word' && !!h.dy, hang = drops ? HANG / h.secs : 0, fall = drops ? (Math.max(0, k - hang) / (1 - hang)) ** 2 : k;
      return { x: h.x + (h.dx ?? 0) * k, y: h.y + (h.dy ?? 0) * fall, w, h: high, angle: 0, k, hurts: k >= hang };
    }
    // it takes up the whole height, there is no jumping over it
    case 'roller': return on ? { x: h.x + (h.dx ?? 0) * (age! / h.secs) - 40, y: -40, w: 40, h: 140, angle: 0, k: age! / h.secs, hurts: true } : null;
    case 'dark': return on ? { x: h.x, y: -40, w, h: 140, angle: 0, k: Math.min(1, age! / h.secs), hurts: age! >= h.secs && age! < h.secs + 0.5 } : null;
  }
}
