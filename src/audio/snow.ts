// A foot in snow. It is not a hiss: hundreds of tiny crusts break one after another, first under the heel, then under the toe.
export const SNOW_RATE = 24000;
// hard: 0 for a step, 1 for a long fall
export function crunch(seed: number, hard: number): Float32Array<ArrayBuffer> {
  let s = seed * 7919 + 17;
  const random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const secs = 0.2 + hard * 0.16, n = Math.round(secs * SNOW_RATE), out = new Float32Array(n), toe = 0.075 + random() * 0.02;
  // how much is breaking at this moment
  const press = (t: number, from: number, long: number) => { const k = (t - from) / long; return k <= 0 || k >= 1 ? 0 : Math.sin(k ** 0.6 * Math.PI) ** 1.4; };
  const weight = (t: number) => (hard > 0.1 ? press(t, 0, secs * 0.95) : press(t, 0, 0.11) * 0.8 + press(t, toe, 0.11));
  for (let i = 0; i < n; i++) {
    const w = weight(i / SNOW_RATE);
    if (random() > w * 0.055) continue;
    // one crust: a short dull knock, most of them small
    const size = 0.12 + random() ** 4, note = (420 + random() ** 2 * 1900) * (Math.PI * 2 / SNOW_RATE), fade = 1 / (SNOW_RATE * (0.0012 + random() * 0.0028));
    for (let k = 0; k < 220 && i + k < n; k++) out[i + k]! += size * Math.sin(k * note) * Math.exp(-k * fade);
  }
  // the snow around it swallows what is sharp, and gives way underneath
  let a = 0, b = 0, low = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SNOW_RATE, noise = random() * 2 - 1;
    low += (noise - low) * 0.045;
    a += (out[i]! + noise * 0.05 * weight(t) - a) * 0.42; b += (a - b) * 0.55;
    out[i] = (b + low * weight(t) * (0.5 + hard * 1.6)) * Math.min(1, i / 60, (n - i) / 240);
    sum += out[i]! ** 2;
  }
  const gain = 0.1 / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) out[i] = Math.max(-0.6, Math.min(0.6, out[i]! * gain));
  return out;
}
