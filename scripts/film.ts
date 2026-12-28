// Screenshots of the intro, some gameplay and the chapter endings.
// node scripts/film.ts <output-folder> [base-url] [full] [name-prefix]
// "full" uses the real renderer instead of the light one
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { ROOMS } from '../src/content/rooms/index.ts';
const [out, url = 'http://localhost:5173', mode] = process.argv.slice(2);
const full = mode === 'full';
const browser = await chromium.launch();
const shoot = async (name: string, setup: string, steps: [string, string][]) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log(name, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text()); });
  await page.goto(`${url}/${full ? '' : '?lite'}`);
  await page.locator('#menu button').first().waitFor();
  // step the frames by hand, otherwise a slow machine gets different shots
  await page.evaluate(`{
    const ids = ${JSON.stringify(ROOMS.map((r) => r.id))};
    const g = window.__game, s = g.scene; window.g = g; window.s = s; s.game.loop.stop();
    let clock = performance.now();
    // Update every frame, but draw only the last: drawing is the slow part.
    window.go = (secs) => { for (let i = 1; i < secs * 60; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } clock += 1000 / 60; s.game.step(clock, 1000 / 60); };
    window.play = (id, save = {}) => { const room = ids.indexOf(id); if (room < 0) throw new Error(id); Object.assign(g.save, { room, attempt: 0, bench: -1, lanterns: [] }, save); g.play(false); go(1.6); };
    window.keys = (k, secs) => { s.script = Array.from({ length: Math.round(secs * 60) }, () => ({ left: k.includes('L'), right: k.includes('R'), jump: k.includes('J') })); go(secs); s.script = null; };
    ${setup}
  }`);
  for (const [label, code] of steps) {
    await page.evaluate(`{ ${code} }`);
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${out}/${name}-${label}.png` });
  }
  await page.close();
};
const routes = JSON.parse(readFileSync(new URL('../tests/replays.json', import.meta.url), 'utf8')) as Record<string, { replay: [string, number][] }>;
const route = (id: string, from: number, to: number) => {
  const all = routes[id]!.replay.flatMap(([k, n]) => Array<string>(n).fill(k)).slice(Math.round(from * 60), Math.round(to * 60));
  return `s.script = ${JSON.stringify(all)}.map((k) => ({ left: k.includes('L'), right: k.includes('R'), jump: k.includes('J') })); go(${all.length / 60}); s.script = null;`;
};
const only = process.argv[5] ?? '';
const at = (x: number, y: number) => `Object.assign(s.sim.state.player, { x: ${x} * 30, y: ${y} * 30, vx: 0, vy: 0, standX: ${x} * 30, standY: ${y} * 30 + 28 });`;
const all: Parameters<typeof shoot>[] = [
  ['big1', 'play("cold-wind");', [['wind', "keys('R', 0.6); go(1)"], ['watch', `play("the-watch"); go(1)`], ['watch2', `${at(24, 18)} go(1)`], ['words', `play("words"); ${at(4, 13)} go(1)`], ['words2', `${at(51, 13)} go(1.4)`]]],
  ['big2', 'play("big-wheel");', [['base', ''], ['mid', `${at(25, 47)} go(1.2)`], ['orbit', `${at(5, 64)} go(1.5)`], ['top', `${at(8, 6)} go(1.2)`], ['nobody', 'play("nobody"); go(1)'], ['hill', 'g.save.falls = 60; s.hill(3, 60, 17, () => {}); go(9)'], ['road', 's.film.time = 10.9; go(0.3); go(12)']]],
  ['off1', 'play("whats-left");', [['left', 'go(2)'], ['left2', `${at(27, 13)} go(1.5)`], ['ana', `play("ana"); go(2); ${at(6, 13)} go(1)`], ['snow', 'play("under-snow"); go(2)'], ['snow2', `${at(31, 11)} go(1.5)`]]],
  ['off2', 'play("empty-wheel"); go(2);', [['base', ''], ['mid', `${at(6, 44)} go(1.2)`], ['top', `${at(26, 6)} go(1.2)`], ['lost', 'play("lost"); go(3)'], ['found1', 'go(6)'], ['found2', 'go(5.4)'], ['found3', 'go(2.5)']]],
  ['home1', 'play("got-you");', [['jump', 'keys("R", 1)'], ['catch', 'keys("R", 1.2)'], ['words', 'play("good-words"); keys("R", 0.8); go(1)'], ['new', `${at(75, 10)} s.pal.place(2210, 330); go(1.5)`], ['water', `play("who-is-that"); ${at(11, 10.9)} s.pal.place(300, 360); go(0.8)`], ['ride', 'play("one-more-ride"); go(1)'], ['last', 'play("last-step"); go(1)'], ['hill', 'g.save.falls = 80; s.hill(4, 80, 23, () => {}); go(10)']]],
  ['last1', 'play("last-step"); g.save.falls = 214; g.save.room = 27; keys("R", 1.9); go(1.2);', [['01', ''], ['02', 'go(6)'], ['03', 'go(2.6)'], ['04', 'go(4.5)'], ['05', 'go(30)'], ['06', 'go(19)'], ['07', 'go(12)'], ['08', 'go(12)'], ['09', 'go(12)'], ['10', 'go(15)'], ['11', 'go(20)']]],
  ['pal1', 'play("got-you");', [['walk', 'keys("R", 1.3)'], ['throw', 'let n = 0; while (!s.sim.state.rescue && n++ < 200) keys("R", 1/60); keys("", 0.15)'], ['hang', 'keys("", 0.3)'], ['up', 'keys("", 0.3)'], ['over', 'keys("", 0.25)'], ['safe', 'keys("", 1.2)'], ['jump', 'keys("J", 0.3)'], ['stop', 'keys("", 1.5)']]],
  ['pal2', 'play("good-words");', [['words', 'keys("R", 0.7); keys("RJ", 0.5); keys("", 0.25)'], ['on', 'keys("", 1)'], ['fall', 'let n = 0; while (!s.sim.state.rescue && n++ < 300) keys("R", 1/60); keys("", 0.55)'], ['back', 'keys("", 1.5)'], ['water', `play("who-is-that"); let m = 0; while (!s.sim.state.rescue && m++ < 300) keys("R", 1/60); keys("", 0.6)`], ['ride', 'play("one-more-ride"); let q = 0; while (s.sim.state.blocks[1].x < 300 && q++ < 900) go(1/60); go(0.1)'], ['after', 'keys("R", 1); keys("RJ", 0.6); keys("", 1)']]],
  ['pal3', 'play("good-words");', [['a', route('good-words', 0, 1.6)], ['b', route('good-words', 1.6, 2.4)], ['c', route('good-words', 2.4, 3.2)], ['d', route('good-words', 3.2, 4.6)], ['e', 'keys("", 1.2)'], ['f', 'let n = 0; while (!s.sim.state.rescue && n++ < 200) keys("L", 1/60); keys("", 0.5)'], ['g', 'keys("", 1.5)']]],
  ['pal4', 'play("one-more-ride");', [['a', route('one-more-ride', 0, 2.5)], ['b', route('one-more-ride', 2.5, 4)], ['c', route('one-more-ride', 4, 7)], ['d', route('one-more-ride', 7, 10)], ['e', route('one-more-ride', 10, 13)], ['f', `play("who-is-that"); ${route('who-is-that', 0, 4)}`], ['g', route('who-is-that', 4, 6.5)], ['h', route('who-is-that', 6.5, 8)]]],
  ['laugh', `play("last-step"); ${route('last-step', 0, 2.2)} if (s.mode === 'play') s.ending(37, () => {}); ` + "window.till = (t) => { while (s.film.time < t) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } go(1 / 60); };", [0.4, 1.2, 2, 4, 6, 7.4].map((t, i): [string, string] => [`0${i + 1}`, `till(${t})`])],
  ['tent', "play('last-step'); s.ending(37, () => {}); s.film.skip(); s.script = []; window.till = (t) => { while (s.film.time < t) { clock += 1000 / 30; s.game.scene.update(clock, 1000 / 30); } go(1 / 60); };", [['01', 'till(100)'], ['02', 'till(131)'], ['03', 'till(138.6)'], ['04', 'till(148)'], ['05', 'till(153.6)'], ['06', 'till(156)']]],
  ...([['window1', [18, 27.6, 39]], ['window2', [54.2, 59]], ['window3', [119, 124, 137.5, 172]]] as const).map(([name, times]): Parameters<typeof shoot> => [name, "play('last-step'); g.save.falls = 37; s.ending(37, () => {}); window.till = (t) => { while (s.film.time < t) { if (t > 52 && s.film.hold !== null && s.film.time >= s.film.hold) s.film.hold = null; clock += 1000 / 30; s.game.scene.update(clock, 1000 / 30); } go(1 / 60); }; ", times.map((t, i): [string, string] => [`0${i + 1}`, `till(${t})`])]),
  ['drum1', 'play("drums");', [['start', 'go(1)'], ['thrown', route('drums', 0, 1.6)], ['gap', `play("drums"); ${at(37, 11)} go(1)`], ['trick', `play("every-trick"); ${at(18, 13)} go(0.8)`], ['again', `play("again"); ${at(36, 12)} go(1)`]]],
  ['drum2', 'play("wrong-drums");', [['before', `${at(50, 12)} go(1)`], ['turn', 'keys("R", 0.72)'], ['turn2', 'keys("", 0.1)'], ['after', 'go(1)'], ['gap', `${at(68, 12)} go(1.2)`], ['ball', `play("wrong-balloons"); go(1.2)`]]],
  ['coat1', 'play("inside-out");', [['start', 'go(1)'], ['float', route('inside-out', 0, 1.7)], ['right', `play("inside-out"); ${at(43, 12)} go(1.4)`], ['drum', `${at(52, 6)} go(0.6)`], ['late', `${at(84, 10)} go(1.4)`], ['worn', `play("nobody"); ${at(66, 19)} go(1.2)`]]],
  ['coat2', 'play("lost");', [['lost', 'go(2)'], ['float', 'keys("J", 0.3); keys("", 0.35)'], ['words', 'play("good-words"); go(1)'], ['round', 'keys("R", 0.75); go(0.3)'], ['boing', 'keys("R", 0.6); go(1)']]],
  ['alone1', 'play("nobody");', [['01', 'go(1)'], ['02', `${at(46, 19)} go(1.2)`], ['03', 'keys("R", 1.0); go(0.5)'], ['04', `${at(68, 19)} go(1.5)`], ['05', `${at(114, 19)} go(1)`], ['06', `${at(131, 19)} go(1.5)`]]],
  ['alone2', 'play("nobody");', [['07', `${at(207, 19)} go(1.5)`], ['08', `${at(270, 12)} go(1.5)`], ['09', `${at(334, 19)} go(1.5)`], ['10', `${at(400, 19)} go(8)`], ['11', `${at(474, 19)} go(1.5)`], ['12', `${at(545, 19)} go(1.5)`]]],
  ['odd1', 'play("every-trick");', [['every', 'go(1)'], ['again', 'play("again"); keys("R", 1.6); go(0.4)'], ['toast', `play("again"); ${at(46, 5)} go(1.2)`], ['ducks', 'play("ducks"); go(1)'], ['lake', 'play("lake"); go(1)'], ['lake2', 'play("lake", { attempt: 1 }); go(1)'], ['bulbs', 'play("old-bulbs"); go(1)'], ['ball', `play("wrong-balloons"); ${at(25, 22)} go(1.4)`]]],
  ['odd2', 'play("cold-wind");', [['wind', `${at(26, 13)} go(1.2)`], ['watch', 'play("the-watch"); keys("R", 2.4); go(0.6)'], ['words', `play("words"); ${at(81, 13)} go(1.4)`], ['wheel', `play("big-wheel"); ${at(6, 64)} go(1.2)`], ['nobody', 'play("nobody"); keys("R", 1.6); go(1)'], ['left', 'play("whats-left"); go(2)'], ['found', `${at(51, 13)} go(1.5)`], ['ana', `play("ana"); ${at(54, 13)} go(2)`]]],
  ['odd3', 'play("empty-wheel");', [['climb', `${at(7, 44)} go(1.6)`], ['lost', 'play("lost"); keys("R", 2.6); go(0.5)'], ['back', 'play("got-you"); go(1)'], ['home', 's.ending(37, () => {}); go(30)']]],
  ['chair', "play('last-step'); s.ending(37, () => {}); s.film.hold = null; s.film.time = 166;", [['01', 'go(4)'], ['02', 'go(5)'], ['03', 'go(3)'], ['04', 'go(4)']]],
  ...([['floor', 30.4], ['ducks', 41], ['glove', 54.4]] as const).map(([name, at]): Parameters<typeof shoot> => [`act-${name}`, `s.credits(37, () => {}); s.script = []; go(${at + 1});`, Array.from({ length: 12 }, (_, i): [string, string] => [String(i + 1).padStart(2, '0'), 'go(0.6)'])]),
  ...([['duck', 'ducks', 'c'], ['horse', 'first-step', 'g'], ['boat', 'easy-way', 's']] as const).map(([name, room, id]): Parameters<typeof shoot> => [`ride-${name}`, `play("${room}", { attempt: 1 }); { const b = s.sim.state.blocks.find((q) => q.id === "${id}"); Object.assign(s.sim.state.player, { x: b.x + b.w / 2 + 8, y: b.y - 110, vx: 0, vy: 150, grounded: false }); s.view.x = b.x; }`, [['01', 'keys("", 0.3)'], ['02', 'keys("", 0.12)'], ['03', 'keys("", 0.12)'], ['04', 'keys("", 0.3)'], ['05', 'keys("RJ", 0.15)'], ['06', 'keys("RJ", 0.2)'], ['07', 'keys("", 0.4)']]]),
  ['roll1', 'play("last-step"); s.ending(37, () => {}); s.film.skip(); s.script = []; go(1.2);', [['01', 'go(6)'], ['02', 'go(6)'], ['03', 'go(8.5)'], ['04', 'go(4)'], ['05', 'go(6)'], ['06', 'go(2)'], ['07', 'go(5.6)'], ['08', 'go(6.8)']]],
  ['roll2', 'play("last-step"); s.ending(37, () => {}); s.film.skip(); s.script = []; go(47);', [['01', ''], ['02', 'go(1.2)'], ['03', 'go(6.4)'], ['04', 'go(7)'], ['05', 'go(8.5)'], ['06', 'go(9)']]],
  ['roll3', 'play("last-step"); s.ending(37, () => {}); s.film.skip(); s.script = []; go(86);', [['01', ''], ['02', 'go(8)'], ['03', 'go(5)'], ['04', 'go(3)'], ['05', 'go(4)'], ['06', 'go(3)'], ['07', 'go(4)'], ['08', 'go(7)']]],
];
const early: Parameters<typeof shoot>[] = [
  ['intro', 'g.play(true); s.film.skip();', [['01', 'go(2.6)'], ['02', 'go(2.7)'], ['03', 'go(1.2)'], ['04', 'go(4.6)'], ['05', 'go(1.8)'], ['06', 'go(1.4)']]],
  ['later', 'g.play(true); go(16.9);', [['01', ''], ['02', 'go(3.7)'], ['03', 'go(2.4)'], ['04', 'go(2.6)'], ['05', 'go(1.1)'], ['06', 'go(2)'], ['07', 'go(2)'], ['08', 'go(2.4)']]],
  ['mid', '', [['again', 'play("again", { bench: 0 }); keys("R", 0.6); go(0.6)'], ['bell', 's.sim.state.player.x = 1260; go(0.55)'], ['ducks', 'play("ducks"); keys("R", 0.5); keys("RJ", 0.5); keys("", 1)'], ['ducks2', 'play("ducks", { bench: 0 }); keys("R", 0.4); go(1.5)']]],
  ['walk', 'play("every-trick"); g.save.falls = 34; g.save.room = 6; s.hill(1, 34, 6, () => s.begin(6, false));', [['01', 'go(1.8)'], ['02', 'go(11)'], ['03', 's.film.skip(); go(3)'], ['04', 'go(3)'], ['05', 'go(1.8)'], ['06', 'go(2.2)'], ['07', 'go(2.5)'], ['08', 'go(2.7)'], ['09', 'go(1)']]],
  ['mid2', 'play("lake");', [['lake', "keys('R', 0.35); go(0.5)"], ['lake2', 's.sim.state.player.x = 260; s.sim.state.player.y = 300; go(0.8)'], ['lake3', 'play("lake", { bench: 0 }); go(0.4)'], ['bulbs', 'play("old-bulbs", { attempt: 1, lanterns: [{ x: 260, y: 330 }] }); go(2.2)'], ['hat', 'play("old-bulbs", { bench: 0 }); keys("R", 0.4); go(1)'], ['balloons', 'play("wrong-balloons"); s.sim.state.player.x = 700; s.sim.state.player.y = 650; go(1.2)'], ['pop', 's.sim.state.player.x = 610; s.sim.state.player.y = 600; go(0.12)'], ['found', 's.sim.state.player.x = 840; s.sim.state.player.y = 170; s.sim.state.player.vy = 0; go(3.2)'], ['hill', 'g.save.falls = 40; s.hill(2, 40, 12, () => {}); go(14)']]],
  ['one', 'play("first-step", { attempt: 1, lanterns: [{ x: 470, y: 364 }] });', [['start', ''], ['poster', "keys('R', 0.5); go(1)"], ['horses', 'play("first-step", { attempt: 1, bench: 0 }); go(1)']]],
  ['coat', 'play("shy-gap", { bench: 0 });', [['bench', "keys('R', 0.35); go(1.2)"], ['steam', "keys('R', 1.2); keys('RJ', 1.3)"]]],
  ['wheel', 'play("runaway");', [['low', ''], ['high', 's.sim.state.player.x = 690; s.sim.state.player.y = 250; s.sim.state.player.grounded = false; keys("", 0.6); go(1.2)'], ['top', 'play("runaway"); s.sim.state.player.x = 815; s.sim.state.player.y = 150; keys("", 0.2); go(1.2)'], ['blast', 'play("runaway"); s.sim.state.player.x = 460; s.sim.state.player.y = 780; s.sim.state.player.grounded = false; s.sim.state.player.vy = 700; let n = 0; while (!s.sim.events.some((e) => e.type === "land") && n++ < 200) go(1/60); go(0.09)']]],
  ['end', 'play("easy-way");', [['boats', 'go(0.5)'], ['leave', 'const p = s.sim.state.player, b = s.sim.state.balloon; p.x = b.x; p.y = b.y; go(1.2)'], ['curtain', 'go(0.6)'], ['idle', 'play("first-step", { attempt: 1 }); go(12)']]],
];
await Promise.all([...early, ...all].filter(([name]) => name.startsWith(only)).map((a) => shoot(...a)));
await browser.close();
