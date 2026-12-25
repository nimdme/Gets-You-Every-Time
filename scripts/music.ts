// Renders each arrangement to a sound file and prints how loud it is: node scripts/music.ts <folder> [base-url]
// Needs a running dev server.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const [out, url = 'http://localhost:5173'] = process.argv.slice(2);
mkdirSync(out!, { recursive: true });
const browser = await chromium.launch();
await Promise.all(['1', '2', '3-low', '3-high', '4', 'found', '5', 'recording'].map(async (name) => {
  const page = await browser.newPage();
  await page.goto(`${url}/?lite`);
  const r = await page.evaluate(async (name) => {
    const at = (p: string) => import(/* @vite-ignore */ p);
    const score = await at('/src/audio/score.ts'), { sing, echo } = await at('/src/audio/voices.ts');
    const rate = 32000, chapter = Number(name[0]) || 5, pace = name === 'found' ? 0.62 : score.PACE[chapter];
    let buffer: AudioBuffer;
    if (name === 'recording') {
      const data = await (await fetch('/src/audio/bittersweet.mp3')).arrayBuffer();
      buffer = await new OfflineAudioContext(1, rate, rate).decodeAudioData(data);
    } else {
      const ctx = new OfflineAudioContext(1, Math.ceil(rate * (96 * pace + 2)), rate), dry = ctx.createGain(), wet = ctx.createGain(), high = ctx.createGain();
      wet.gain.value = score.ECHO[chapter]; high.gain.value = name === '3-low' ? 0.05 : 1;
      high.connect(dry); dry.connect(ctx.destination); dry.connect(wet).connect(echo(ctx)).connect(ctx.destination);
      for (const pass of [0, 1]) for (const n of name === 'found' ? score.returning() : score.arrange(chapter, pass)) sing(ctx, n.high ? high : dry, n.voice, n.midi, (pass * 48 + n.at) * pace + 0.05, n.len * pace, n.gain);
      buffer = await ctx.startRendering();
    }
    const d = buffer.getChannelData(0), end = Math.min(d.length, buffer.sampleRate * 57);
    let peak = 0, sum = 0, first = -1;
    for (let i = 0; i < end; i++) { const v = Math.abs(d[i]!); peak = Math.max(peak, v); sum += v * v; if (first < 0 && v > 0.01) first = i / buffer.sampleRate; }
    let wav = '';
    if (name !== 'recording') { const pcm = new Uint8Array(Int16Array.from(d, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer); for (let i = 0; i < pcm.length; i += 8192) wav += String.fromCharCode(...pcm.subarray(i, i + 8192)); }
    return { peak, db: 10 * Math.log10(sum / end), first, secs: buffer.duration, wav: btoa(wav) };
  }, name);
  console.log(name.padEnd(10), `average ${r.db.toFixed(1)} dB, peak ${r.peak.toFixed(2)}, starts at ${r.first.toFixed(2)} s, ${r.secs.toFixed(0)} s long`);
  if (r.wav) {
    const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(32000, 24); h.writeUInt32LE(64000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    writeFileSync(`${out}/chapter-${name}.wav`, Buffer.concat([h, pcm]));
  }
}));
await browser.close();
