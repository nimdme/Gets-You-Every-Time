import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CARE } from '../../src/content/care.ts';

const HOME = 'https://getsyoueverytime.nven.me/';
const read = (file: string) => readFileSync(file, 'utf8');
const page = read('index.html'), about = read('about/index.html'), manifest = read('public/manifest.webmanifest'), sitemap = read('public/sitemap.xml'), robots = read('public/robots.txt');
const meta = (name: string) => page.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))?.[1] ?? '';

/** Width and height of a JPEG, from its frame header. */
function size(file: string): [number, number] {
  const b = readFileSync(file);
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1]! >= 0xc0 && b[i + 1]! <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  throw new Error(`${file} has no size`);
}

const SPOILER = /dementia|alzheimer|memor(y|ies)|forg[eo]t|grand(pa|father|child)|tomas|wren|visiting|hospital|care home|twist|illness|disab/i;

test('nothing on the homepage gives the story away', () => {
  const body = page.slice(page.indexOf('<body>')), title = page.match(/<title>(.*)<\/title>/)![1]!;
  for (const text of [title, body, manifest, meta('og:image:alt')]) expect(text).not.toMatch(SPOILER);
});

test('search results say what it is about, but not the twist', () => {
  expect(meta('description')).toMatch(/dementia/);
  expect(meta('description')).not.toMatch(/tomas|wren|you are|all along/i);
});

test('a link from a friend gives nothing away', () => {
  for (const name of ['og:title', 'og:description', 'og:image:alt']) {
    expect(meta(name).length).toBeGreaterThan(10);
    expect(meta(name)).not.toMatch(SPOILER);
  }
});

test('the page about dementia has the same help as the game, and hides the ending', () => {
  for (const { url } of CARE.links) expect(about).toContain(`href="${url}"`);
  for (const tip of CARE.parts[1]!.text) expect(about).toContain(tip);
  expect(about.replace(/<details>[\s\S]*<\/details>/, '')).not.toMatch(/tomas|wren/i);
});

test('every address is ours and every file is there', () => {
  const ours = [page, about, sitemap, robots].flatMap((t) => [...t.matchAll(/https:\/\/[^"<\s]*nven\.me[^"<\s]*/g)].map((m) => m[0]));
  expect(ours.length).toBeGreaterThan(10);
  for (const link of ours) {
    expect(link.startsWith(HOME)).toBe(true);
    const file = link.slice(HOME.length).split('#')[0]!;
    if (file) expect(existsSync(file === 'about/' ? 'about/index.html' : `public/${file}`), file).toBe(true);
  }
  const { icons, screenshots } = JSON.parse(manifest) as Record<'icons' | 'screenshots', { src: string; sizes: string }[]>;
  for (const { src } of [...icons, ...screenshots]) expect(existsSync(`public/${src}`), src).toBe(true);
  for (const { src, sizes } of screenshots) expect(size(`public/${src}`).join('x')).toBe(sizes);
});

test('the page says what search engines and chats look for', () => {
  expect(page).toContain(`<link rel="canonical" href="${HOME}">`);
  expect(page.match(/<title>(.*)<\/title>/)![1]!.length).toBeLessThanOrEqual(60);
  for (const p of [page, about]) {
    const { length } = p.match(/<meta name="description" content="([^"]*)"/)![1]!;
    expect(length).toBeGreaterThan(70);
    expect(length).toBeLessThanOrEqual(160);
  }
  expect(size('public/share.jpg')).toEqual([Number(meta('og:image:width')), Number(meta('og:image:height'))]);
  expect(readFileSync('public/share.jpg').length).toBeLessThan(300_000);
  const data = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!);
  expect(data['@graph'].map((x: { name: string }) => x.name)).toEqual(['Gets You Every Time', 'Gets You Every Time']);
});

test('every new drawing replaces one that exists', () => {
  const names = (dir: string) => readdirSync(dir).filter((f) => /\.(png|webp|jpg|svg)$/.test(f)).map((f) => f.replace(/\.\w+$/, ''));
  const drawn = names('art/drawn');
  expect(drawn.length).toBeGreaterThan(50);
  for (const name of names('art/custom')) expect(drawn, `art/custom/${name}`).toContain(name);
});

// Without this file, Cloudflare Pages answers every wrong address with the game itself.
test('a wrong address has a page of its own', () => {
  const lost = read('public/404.html');
  expect(lost).toContain('content="noindex"');
  expect(lost).not.toMatch(SPOILER);
});
