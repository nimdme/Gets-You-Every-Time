// Saves moments from the intro, play and chapter ending: node scripts/film.ts <output-folder> [base-url] [full]
// `full` uses the real renderer.
import { chromium } from '@playwright/test';
const [out, url = 'http://localhost:5173', mode] = process.argv.slice(2);
const full = mode === 'full';
const browser = await chromium.launch();
const shoot = async (name: string, setup: string, steps: [string, string][]) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log(name, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text()); });
  await page.goto(`${url}/${full ? '' : '?lite'}`);
  await page.locator('#menu button').first().waitFor();
  // Frames are stepped by hand, so results do not depend on how fast this machine draws.
  await page.evaluate(`{
    const g = window.__game, s = g.scene; window.g = g; window.s = s; s.game.loop.stop();
    let clock = performance.now();
    // Update every frame, but draw only the last: drawing is the slow part.
    window.go = (secs) => { for (let i = 1; i < secs * 60; i++) { clock += 1000 / 60; s.game.scene.update(clock, 1000 / 60); } clock += 1000 / 60; s.game.step(clock, 1000 / 60); };
    window.play = (room, save = {}) => { Object.assign(g.save, { room, attempt: 0, bench: -1, lanterns: [] }, save); g.play(false); go(1.6); };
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
// `node scripts/film.ts <folder> <url> full big` takes only the shots whose names start with "big".
const only = process.argv[5] ?? '';
const at = (x: number, y: number) => `Object.assign(s.sim.state.player, { x: ${x} * 30, y: ${y} * 30, vx: 0, vy: 0, standX: ${x} * 30, standY: ${y} * 30 + 28 });`;
const all: Parameters<typeof shoot>[] = [
  ['big1', 'play(10);', [['wind', "keys('R', 0.6); go(1)"], ['watch', `play(11); go(1)`], ['watch2', `${at(24, 18)} go(1)`], ['words', `play(12); ${at(4, 13)} go(1)`], ['words2', `${at(51, 13)} go(1.4)`]]],
  ['big2', 'play(13);', [['base', ''], ['mid', `${at(25, 47)} go(1.2)`], ['orbit', `${at(5, 64)} go(1.5)`], ['top', `${at(8, 6)} go(1.2)`], ['nobody', 'play(14); go(1)'], ['hill', 'g.save.falls = 60; s.hill(3, 60, 15, () => {}); go(9)'], ['road', 's.film.time = 10.9; go(0.3); go(12)']]],
  ['off1', 'play(15);', [['left', 'go(2)'], ['left2', `${at(27, 13)} go(1.5)`], ['ana', `play(16); go(2); ${at(6, 13)} go(1)`], ['snow', 'play(17); go(2)'], ['snow2', `${at(31, 11)} go(1.5)`]]],
  ['off2', 'play(18); go(2);', [['base', ''], ['mid', `${at(6, 44)} go(1.2)`], ['top', `${at(26, 6)} go(1.2)`], ['lost', 'play(19); go(3)'], ['found1', 'go(6)'], ['found2', 'go(5.4)'], ['found3', 'go(2.5)']]],
  ['home1', 'play(20);', [['jump', 'keys("R", 1)'], ['catch', 'keys("R", 1.2)'], ['words', 'play(21); keys("R", 0.8); go(1)'], ['new', `${at(54, 10)} s.pal.place(1580, 330); go(1.5)`], ['water', `play(22); ${at(11, 10.9)} s.pal.place(300, 360); go(0.8)`], ['ride', 'play(23); go(1)'], ['last', 'play(24); go(1)'], ['hill', 'g.save.falls = 80; s.hill(4, 80, 20, () => {}); go(10)']]],
  ['last1', 'play(24); g.save.falls = 214; g.save.room = 24; keys("R", 1.9); go(1.2);', [['01', ''], ['02', 'go(6)'], ['03', 'go(2.6)'], ['04', 'go(4.5)'], ['05', 'go(30)'], ['06', 'go(19)'], ['07', 'go(8)'], ['08', 'go(8.5)'], ['09', 'go(6)'], ['10', 'go(4)'], ['11', '']]],
  ['echo1', 'play(24); g.save.falls = 214; s.ending(214, () => {}); go(14);', [['01', ''], ['02', 'go(2.7)'], ['03', 'go(2.7)'], ['04', 'go(5.8)'], ['05', 'go(5.8)'], ['06', 'go(5.6)'], ['07', 'go(8)'], ['08', 'go(46)']]],
  ['alone1', 'play(14);', [['01', 'go(1)'], ['02', `${at(47, 13)} go(1.2)`], ['03', 'keys("R", 1.0); go(0.5)'], ['04', `${at(72, 13)} go(1.5)`], ['05', `${at(80, 12)} go(1)`], ['06', `${at(120, 13)} go(1.5)`]]],
  ['alone2', 'play(14);', [['07', `${at(148, 13)} go(1.5)`], ['08', `${at(196, 13)} go(1.5)`], ['09', `${at(228, 12)} go(1.5)`], ['10', `${at(262, 13)} go(8)`], ['11', `${at(297, 13)} go(1.5)`], ['12', `${at(342, 13)} go(1.5)`]]],
  ['odd1', 'play(4);', [['every', 'go(1)'], ['again', 'play(5); keys("R", 1.6); go(0.4)'], ['toast', `play(5); ${at(46, 5)} go(1.2)`], ['ducks', 'play(6); go(1)'], ['lake', 'play(7); go(1)'], ['lake2', 'play(7, { attempt: 1 }); go(1)'], ['bulbs', 'play(8); go(1)'], ['ball', `play(9); ${at(25, 22)} go(1.4)`]]],
  ['odd2', 'play(10);', [['wind', `${at(26, 13)} go(1.2)`], ['watch', 'play(11); keys("R", 2.4); go(0.6)'], ['words', `play(12); ${at(81, 13)} go(1.4)`], ['wheel', `play(13); ${at(6, 64)} go(1.2)`], ['nobody', 'play(14); keys("R", 1.6); go(1)'], ['left', 'play(15); go(2)'], ['found', `${at(51, 13)} go(1.5)`], ['ana', `play(16); ${at(54, 13)} go(2)`]]],
  ['odd3', 'play(18);', [['climb', `${at(7, 44)} go(1.6)`], ['lost', 'play(19); keys("R", 2.6); go(0.5)'], ['back', 'play(20); go(1)'], ['home', 's.ending(37, () => {}); go(30)']]],
  ['roll1', 'play(24); s.ending(37, () => {}); s.film.skip(); s.script = []; go(1.2);', [['01', 'go(6)'], ['02', 'go(6)'], ['03', 'go(8.5)'], ['04', 'go(4)'], ['05', 'go(6)'], ['06', 'go(2)'], ['07', 'go(5.6)'], ['08', 'go(6.8)']]],
  ['roll2', 'play(24); s.ending(37, () => {}); s.film.skip(); s.script = []; go(47);', [['01', ''], ['02', 'go(1.2)'], ['03', 'go(6.4)'], ['04', 'go(7)'], ['05', 'go(8.5)'], ['06', 'go(9)']]],
  ['roll3', 'play(24); s.ending(37, () => {}); s.film.skip(); s.script = []; go(86);', [['01', ''], ['02', 'go(8)'], ['03', 'go(5)'], ['04', 'go(3)'], ['05', 'go(4)'], ['06', 'go(3)'], ['07', 'go(4)'], ['08', 'go(7)']]],
];
const early: Parameters<typeof shoot>[] = [
  ['intro', 'g.play(true);', [['01', 'go(2.6)'], ['02', 'go(2.7)'], ['03', 'go(1.2)'], ['04', 'go(4.6)'], ['05', 'go(1.8)'], ['06', 'go(1.4)']]],
  ['later', 'g.play(true); go(16.9);', [['01', ''], ['02', 'go(3.7)'], ['03', 'go(2.4)'], ['04', 'go(2.6)'], ['05', 'go(1.1)'], ['06', 'go(2)'], ['07', 'go(2)'], ['08', 'go(2.4)']]],
  ['mid', '', [['again', 'play(5, { bench: 0 }); keys("R", 0.6); go(0.6)'], ['bell', 's.sim.state.player.x = 1260; go(0.55)'], ['ducks', 'play(6); keys("R", 0.5); keys("RJ", 0.5); keys("", 1)'], ['ducks2', 'play(6, { bench: 0 }); keys("R", 0.4); go(1.5)']]],
  ['walk', 'play(4); g.save.falls = 34; g.save.room = 5; s.hill(1, 34, 5, () => s.begin(5, false));', [['01', 'go(1.8)'], ['02', 'go(11)'], ['03', 's.film.skip(); go(3)'], ['04', 'go(3)'], ['05', 'go(1.8)'], ['06', 'go(2.2)'], ['07', 'go(2.5)'], ['08', 'go(2.7)'], ['09', 'go(1)']]],
  ['mid2', 'play(7);', [['lake', "keys('R', 0.35); go(0.5)"], ['lake2', 's.sim.state.player.x = 260; s.sim.state.player.y = 300; go(0.8)'], ['lake3', 'play(7, { bench: 0 }); go(0.4)'], ['bulbs', 'play(8, { attempt: 1, lanterns: [{ x: 260, y: 330 }] }); go(2.2)'], ['hat', 'play(8, { bench: 0 }); keys("R", 0.4); go(1)'], ['balloons', 'play(9); s.sim.state.player.x = 700; s.sim.state.player.y = 650; go(1.2)'], ['pop', 's.sim.state.player.x = 610; s.sim.state.player.y = 600; go(0.12)'], ['found', 's.sim.state.player.x = 840; s.sim.state.player.y = 170; s.sim.state.player.vy = 0; go(3.2)'], ['hill', 'g.save.falls = 40; s.hill(2, 40, 10, () => {}); go(14)']]],
  ['one', 'play(0, { attempt: 1, lanterns: [{ x: 470, y: 364 }] });', [['start', ''], ['poster', "keys('R', 0.5); go(1)"], ['horses', 'play(0, { attempt: 1, bench: 0 }); go(1)']]],
  ['coat', 'play(1, { bench: 0 });', [['bench', "keys('R', 0.35); go(1.2)"], ['steam', "keys('R', 1.2); keys('RJ', 1.3)"]]],
  ['wheel', 'play(2);', [['low', ''], ['high', 's.sim.state.player.x = 690; s.sim.state.player.y = 250; s.sim.state.player.grounded = false; keys("", 0.6); go(1.2)'], ['top', 'play(2); s.sim.state.player.x = 815; s.sim.state.player.y = 150; keys("", 0.2); go(1.2)'], ['blast', 'play(2); s.sim.state.player.x = 460; s.sim.state.player.y = 780; s.sim.state.player.grounded = false; s.sim.state.player.vy = 700; let n = 0; while (!s.sim.events.some((e) => e.type === "land") && n++ < 200) go(1/60); go(0.09)']]],
  ['end', 'play(3);', [['boats', 'go(0.5)'], ['leave', 'const p = s.sim.state.player, b = s.sim.state.balloon; p.x = b.x; p.y = b.y; go(1.2)'], ['curtain', 'go(0.6)'], ['idle', 'play(0, { attempt: 1 }); go(12)']]],
];
await Promise.all([...early, ...all].filter(([name]) => name.startsWith(only)).map((a) => shoot(...a)));
await browser.close();
