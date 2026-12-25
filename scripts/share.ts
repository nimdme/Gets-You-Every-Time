// Makes the share pictures, store covers, icons and screenshots from the game's own art: node scripts/share.ts [base-url]
// A hand-made picture in art/custom/site/ is used as it is. The pictures must not give the story away: only Chapters 1 and 2, and never the tall figure.
import { chromium, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5173';
for (const d of ['public', 'press', 'art/drawn/site']) mkdirSync(d, { recursive: true });
const browser = await chromium.launch();
const HAND = `{ const s = window.__game.scene; s.game.loop.stop(); let clock = performance.now();
  window.go = (secs) => { for (let i = 1; i < secs * 60; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } clock += 1000 / 60; s.game.step(clock, 1000 / 60); }; }`;
const open = async (width: number, height: number, sharp = false): Promise<Page> => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log(e.message));
  // The figure is shown large here, so it is drawn at twice the usual size.
  if (sharp) await page.route('**/src/art/textures.ts*', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/weak\(\) \? 1 : 2/, 'weak() ? 1 : 4') }); });
  await page.goto(url);
  await page.locator('#menu button').first().waitFor();
  await page.evaluate(HAND);
  return page;
};

// The pieces: the empty title skyline, and the figure reaching out.
const back = await open(1920, 1080);
await back.evaluate('go(3)');
await back.waitForTimeout(3500);
await back.screenshot({ path: 'press/title.jpg', type: 'jpeg', quality: 86 });
await back.addStyleTag({ content: '#menu, #pause { display: none !important }' });
await back.evaluate('go(2)');
const sky = `data:image/png;base64,${(await back.screenshot()).toString('base64')}`;
await back.close();
const art = await open(960, 540, true);
const hero = await art.evaluate(() => (window as any).__game.scene.textures.get('player.fall').getSourceImage().toDataURL());
await art.close();
const rye = readFileSync('node_modules/@fontsource/rye/files/rye-latin-400-normal.woff2').toString('base64');

interface Cover { file: string; w: number; h: number; /** Size of a letter, and the middle of the title. */ size: number; tx: number; ty: number; /** The balloon's middle and width. */ bx: number; by: number; bw: number; /** The figure's middle and width. */ hx: number; hy: number; hw: number; skyX: string; /** For a very wide picture: how tall the sky is, and which part of it shows. */ skyH?: string; skyY?: string; }
const cover = async ({ file, w, h, size, tx, ty, bx, by, bw, hx, hy, hw, skyX, skyH = '108%', skyY = '100%' }: Cover) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), k = bw / 52;
  await page.setContent(`<style>@font-face { font-family: Rye; src: url(data:font/woff2;base64,${rye}); }
    body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; position: relative; background: url(${sky}) ${skyX} ${skyY} / auto ${skyH}; }
    body::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse 60% 55% at ${tx}px ${ty}px, #1f142988, #1f142900); }
    h1 { position: absolute; left: ${tx}px; top: ${ty}px; translate: -50% -50%; margin: 0; font: 400 ${size}px/.98 Rye; text-align: center; white-space: nowrap; color: #fff0d2; text-shadow: 0 .018em 0 #1f1429, 0 .036em 0 #1f1429, 0 .054em 0 #1f1429; }
    img, svg { position: absolute; overflow: visible; }</style>
    <h1>Gets You<br>Every Time</h1>
    <svg style="left:0;top:0" width="${w}" height="${h}"><defs><radialGradient id="g"><stop stop-color="#ffdf9a" stop-opacity=".55"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient></defs>
      <circle cx="${bx}" cy="${by}" r="${bw * 1.7}" fill="url(#g)"/>
      <g transform="translate(${bx} ${by}) rotate(7) scale(${k})"><path d="M0 36q9 24 0 44t-4 32" fill="none" stroke="#fbe6c2" stroke-width="1.8" stroke-linecap="round"/><ellipse rx="26" ry="32" fill="#e5383b"/><path d="M0 30l-7 9h14z" fill="#e5383b"/><ellipse cx="-11" cy="-12" rx="5.5" ry="10" fill="#fff" opacity=".42" transform="rotate(24 -11 -12)"/></g>
      <path d="M${hx} ${hy}q${-hw * 0.2} ${-hw * 0.14} ${-hw * 0.36} ${hw * 0.01}t${-hw * 0.3} ${-hw * 0.04}" fill="none" stroke="#e5383b" stroke-width="${hw * 0.05}" stroke-linecap="round"/></svg>
    <img src="${hero}" style="left:${hx - hw / 2}px;top:${hy - hw / 2}px;width:${hw}px;rotate:8deg">`);
  await page.evaluate(() => document.fonts.load('40px Rye').then(() => document.fonts.ready));
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await page.close();
};
await Promise.all([
  // What a shared link shows.
  cover({ file: 'public/share.jpg', w: 1200, h: 630, size: 124, tx: 400, ty: 246, bx: 1050, by: 140, bw: 122, hx: 915, hy: 400, hw: 220, skyX: '30%' }),
  cover({ file: 'public/share-square.jpg', w: 1200, h: 1200, size: 172, tx: 600, ty: 700, bx: 850, by: 190, bw: 140, hx: 660, hy: 370, hw: 270, skyX: '38%' }),
  // For shops and videos.
  cover({ file: 'press/cover-itch-630x500.jpg', w: 630, h: 500, size: 86, tx: 315, ty: 296, bx: 436, by: 70, bw: 52, hx: 352, hy: 140, hw: 116, skyX: '38%' }),
  // The top of the README.
  cover({ file: 'press/banner.jpg', w: 1600, h: 560, size: 150, tx: 560, ty: 240, bx: 1320, by: 120, bw: 112, hx: 1185, hy: 398, hw: 230, skyX: '0%', skyH: '162%', skyY: '60%' }),
  cover({ file: 'press/cover-1920x1080.jpg', w: 1920, h: 1080, size: 205, tx: 650, ty: 425, bx: 1680, by: 240, bw: 200, hx: 1455, hy: 670, hw: 360, skyX: '30%' }),
]);

// The button in the README, like the one on the title.
const button = await browser.newPage({ viewport: { width: 400, height: 100 }, deviceScaleFactor: 2 });
await button.setContent(`<style>@font-face { font-family: Rye; src: url(data:font/woff2;base64,${rye}); } body { margin: 0; height: 100px; display: grid; place-content: center; background: transparent; }
  p { margin: 0; padding: 13px 38px 16px; border-radius: 99px; background: #cf4b45; border: 3px solid #ffdf9a; box-shadow: 0 5px 0 #1f1429; color: #fff3dc; font: 400 32px/1.1 Rye; white-space: nowrap; }</style><p>Come in and play</p>`);
await button.evaluate(() => document.fonts.load('32px Rye').then(() => document.fonts.ready));
await button.screenshot({ path: 'press/play.png', omitBackground: true });
await button.close();

// Icons. The browser tab gets a balloon with nothing behind it.
const balloon = (n: number, bare: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 100 100">${bare ? '<path d="M50 72q9 10 0 26" fill="none" stroke="#c9a37a" stroke-width="4.5" stroke-linecap="round"/><ellipse cx="50" cy="38" rx="29" ry="36" fill="#e5383b"/><path d="M50 71l-8 9h16z" fill="#e5383b"/><ellipse cx="38" cy="25" rx="6" ry="11" fill="#fff" opacity=".45" transform="rotate(24 38 25)"/>' : ''}</svg>`;
writeFileSync('public/favicon.svg', balloon(48, true));
const tab = await browser.newPage({ viewport: { width: 48, height: 48 } });
await tab.setContent(`<body style="margin:0;background:transparent">${balloon(48, true)}`);
const png = await tab.screenshot({ omitBackground: true }), head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = 48; head[7] = 48; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync('public/favicon.ico', Buffer.concat([head, png]));

// Play itself.
const saved = JSON.parse(readFileSync('tests/replays.json', 'utf8')) as Record<string, { attempt: number; replay: [string, number][] }>;
const ids = Object.keys(saved);
await Promise.all(([['floor', 'first-step', 1.75], ['wheel', 'runaway', 6.2], ['lake', 'lake', 3.1]] as const).map(async ([name, id, at]) => {
  const page = await open(1280, 720), { attempt, replay } = saved[id]!;
  await page.addStyleTag({ content: '#pause, #caption, #hint { display: none !important }' });
  await page.evaluate(([room, attempt, replay, at]) => {
    const w = window as any, g = w.__game, s = g.scene;
    g.save.room = room; g.save.attempt = attempt; g.play(false);
    while (s.mode !== 'play') w.go(1 / 60);
    s.script = replay.flatMap(([k, n]) => Array.from({ length: n }, () => ({ left: k.includes('L'), right: k.includes('R'), jump: k.includes('J') })));
    w.go(at);
  }, [ids.indexOf(id), attempt, replay, at] as const);
  await page.screenshot({ path: `public/play-${name}.jpg`, type: 'jpeg', quality: 84 });
}));
await browser.close();

// Everything goes to art/drawn/site/ for whoever draws it properly one day, and what they have drawn is used.
for (const dir of ['public', 'press']) for (const file of readdirSync(dir).filter((f) => /\.(jpg|png|svg|ico)$/.test(f))) {
  if (existsSync(`art/custom/site/${file}`)) copyFileSync(`art/custom/site/${file}`, `${dir}/${file}`);
  else copyFileSync(`${dir}/${file}`, `art/drawn/site/${file}`);
}
