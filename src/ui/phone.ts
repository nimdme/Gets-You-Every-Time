// we turn the page on its side for these. Same query as in style.css
const UPRIGHT = matchMedia('(orientation: portrait) and (pointer: coarse)');
export const turned = (): boolean => UPRIGHT.matches;
export const coarse = (): boolean => matchMedia('(pointer: coarse)').matches;

// iPhones can't do this in the browser, only from the home screen
export const canFill = (): boolean => document.fullscreenEnabled === true && !installed();
export const isFull = (): boolean => document.fullscreenElement !== null;
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !isFull();
export const needsHomeScreen = (): boolean => /iPhone|iPod/.test(navigator.userAgent) && !document.fullscreenEnabled && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

// only works on a press
export async function fill(on = true): Promise<void> {
  try {
    if (!on) { if (isFull()) await document.exitFullscreen(); return; }
    if (!canFill()) return;
    if (!isFull()) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (coarse()) await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
  } catch { /* not allowed, it's fine without */ }
}

// buzz, pause, buzz in ms
const BUZZ = {
  crumble: [28], spring: [22], thud: [45], shove: [55], fall: [35, 45, 90], tumble: [60, 40, 130],
  caught: [18, 70, 30],
  heart: [35, 130, 60, 720, 35, 130, 60],
};
export type Buzz = keyof typeof BUZZ;
const length = (b: number[]) => b.reduce((n, ms) => n + ms, 0);
// iPhones can't
export const canBuzz = (): boolean => coarse() && 'vibrate' in navigator;
let busy = { until: 0, length: 0 };
export function buzz(kind: Buzz): void {
  if (!canBuzz()) return;
  const now = performance.now(), ms = length(BUZZ[kind]);
  // a new buzz cuts off the last one
  if (now < busy.until && ms < busy.length) return;
  busy = { until: now + ms, length: ms };
  navigator.vibrate(BUZZ[kind]);
}
export function stopBuzz(): void { if (canBuzz() && performance.now() < busy.until) navigator.vibrate(0); busy = { until: 0, length: 0 }; }

let lock: WakeLockSentinel | null = null, wanted = false;
export function stayAwake(on: boolean): void {
  wanted = on;
  if (!on) { void lock?.release(); lock = null; return; }
  if (lock && !lock.released) return;
  navigator.wakeLock?.request('screen').then((l) => { if (wanted) lock = l; else void l.release(); }, () => { /* low battery or not supported */ });
}
