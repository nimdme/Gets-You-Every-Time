// Renders each arrangement to a wav and prints how loud it is.
// node scripts/music.ts <folder> [base-url]
// needs the dev server running. The last scene and the credits are recordings, see scripts/compose.ts
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const [out, url = 'http://localhost:5173'] = process.argv.slice(2);
mkdirSync(out!, { recursive: true });
const browser = await chromium.launch();
const only = process.argv[4];
await Promise.all(['1', '2', '3-low', '3-high', '4', 'found', '5', 'parade'].filter((n) => !only || n === only).map(async (name) => {
  const page = await browser.newPage();
  await page.goto(`${url}/?lite`);
  const r = await page.evaluate(async (name) => {
    const at = (p: string) => import(/* @vite-ignore */ p);
    const score = await at('/src/audio/score.ts'), { sing, echo } = await at('/src/audio/voices.ts');
    const rate = 32000, chapter = Number(name[0]) || 5, pace = name === 'found' ? 0.62 : name === 'parade' ? score.PARADE : score.PACE[chapter];
    const ctx = new OfflineAudioContext(1, Math.ceil(rate * (name === 'parade' ? 2 * 48 * pace + 3 : 96 * pace + 2)), rate), dry = ctx.createGain(), wet = ctx.createGain(), high = ctx.createGain();
    wet.gain.value = score.ECHO[chapter]; high.gain.value = name === '3-low' ? 0.05 : 1;
    high.connect(dry); dry.connect(ctx.destination); dry.connect(wet).connect(echo(ctx)).connect(ctx.destination);
    if (name === 'parade') { for (const [k, size] of [1, 4].entries()) for (const n of score.parade(size)) sing(ctx, dry, n.voice, n.midi, (k * 48 + n.at) * pace + 0.05, n.len * pace, n.gain); }
    else for (const pass of [0, 1]) for (const n of name === 'found' ? score.returning() : score.arrange(chapter, pass)) sing(ctx, n.high ? high : dry, n.voice, n.midi, (pass * 48 + n.at) * pace + 0.05, n.len * pace, n.gain);
    const buffer = await ctx.startRendering();
    const d = buffer.getChannelData(0), end = Math.min(d.length, buffer.sampleRate * 57);
    let peak = 0, sum = 0, first = -1;
    const every = name === 'parade' ? Array.from({ length: Math.floor(d.length / buffer.sampleRate / 5) }, (_, k) => { let p = 0, q = 0; for (let i = k * 5 * rate; i < (k + 1) * 5 * rate; i++) { p = Math.max(p, Math.abs(d[i]!)); q += d[i]! ** 2; } return `${(10 * Math.log10(q / (5 * rate) + 1e-9)).toFixed(0)}/${p.toFixed(2)}`; }).join(' ') : '';
    for (let i = 0; i < end; i++) { const v = Math.abs(d[i]!); peak = Math.max(peak, v); sum += v * v; if (first < 0 && v > 0.01) first = i / buffer.sampleRate; }
    let wav = '';
    { const pcm = new Uint8Array(Int16Array.from(d, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer); for (let i = 0; i < pcm.length; i += 8192) wav += String.fromCharCode(...pcm.subarray(i, i + 8192)); }
    return { peak, db: 10 * Math.log10(sum / end), first, secs: buffer.duration, every, wav: btoa(wav) };
  }, name);
  console.log(name.padEnd(10), `average ${r.db.toFixed(1)} dB, peak ${r.peak.toFixed(2)}, starts at ${r.first.toFixed(2)} s, ${r.secs.toFixed(0)} s long`, r.every && `\n  every 5 s, average dB/peak: ${r.every}`);
  if (r.wav) {
    const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(32000, 24); h.writeUInt32LE(64000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    writeFileSync(`${out}/chapter-${name}.wav`, Buffer.concat([h, pcm]));
  }
}));
await browser.close();
