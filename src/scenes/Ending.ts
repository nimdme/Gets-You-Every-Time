import type Phaser from 'phaser';
import { PAPER, RES } from '../art/textures.ts';
import { HOME } from '../content/oddities.ts';
import type { LineId } from '../content/story.ts';
import { BESIDE } from './Companion.ts';
import { credits } from './Credits.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';
import { windowGlass } from './Window.ts';

const FLOOR = 480, TOMAS = 580, WREN = 384, MEET = { x: 479, y: 397 };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const shade = (a: number, b: number, k: number) => [16, 8, 0].reduce((n, s) => n | (Math.round(mix((a >> s) & 255, (b >> s) & 255, k)) << s), 0);

/**
 * SPOILERS: the whole ending. The step drops an inch, he laughs, and the carnival folds away
 * into the room where it has been told all along. He asks his question, and the player does
 * the one thing left to do, which is to reach out. The window answers first. See docs/STORY.md.
 */
export function ending(s: RoomScene, falls: number, done: () => void): void {
  const { audio, captions } = s.host;
  const say = (at: number, line: LineId) => ({ at, run: () => captions.say(line) });
  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const p = s.sim.state.player, x = p.x + 9, y = p.y + 28, dark = 0x0b0712;
  s.mode = 'film';
  s.staged = true;
  s.balloon.setVisible(false);
  captions.clear();
  captions.names = true; // From here on, nothing is hidden.
  audio.setMood('room');
  audio.prepare();

  // The room. Everything is placed by its position in the view.
  const { left, top } = s;
  const room = put(s.add.container(left, top).setDepth(52).setAlpha(0));
  const image = (key: string, ix: number, iy: number, size = 1) => s.add.image(ix, iy, key).setScale(size / RES);
  const glass = windowGlass(s, falls);
  const person = (key: string, at: number) => image(key, at, FLOOR).setOrigin(0.5, 1);
  // Heads turn about the neck.
  const head = (key: string, hx: number, hy: number, neck: number) => image(key, hx, hy).setOrigin(neck / 90, 78 / 90);
  const tomas = person('home.tomas', TOMAS), wren = person('home.wren', WREN), arm = person('home.arm', TOMAS);
  const bowed = head('home.tomas.head', TOMAS + 10, FLOOR - 170, 48), up = head('home.tomas.look', TOMAS + 10, FLOOR - 170, 48).setAlpha(0);
  const smile = head('home.wren.head', WREN - 20, FLOOR - 170, 40), look = head('home.wren.look', WREN - 20, FLOOR - 170, 40);
  const drawing = s.add.image(832, 176, 'drawing.us').setScale(0.86 / PAPER.res).setAngle(-2);
  const balloon = image('home.balloon', 728, 208, 1.45).setOrigin(0.5, 0.42), lines = s.add.graphics(), arms = s.add.graphics(), dial = s.add.graphics();
  const lampGlow = image('glow', 216, 344, 2.6), both = image('glow', MEET.x, MEET.y - 30, 5).setAlpha(0);
  const wall = image('home.room', -16, -9).setOrigin(0).setScale(992 / 960 / RES);
  // Everything that turned up in the wrong place, back where it lives.
  const things = Object.entries(HOME).map(([item, [ix, iy, size]]) => image(`home.${item}`, ix, iy, size).setOrigin(0.5, 0.98));
  wall.setPosition(0, 0).setScale(1 / RES);
  const edge = s.add.rectangle(-60, -60, 1080, 660, 0x5a4655).setOrigin(0);
  room.add([edge, glass.box, wall, dial, drawing, ...things, lampGlow, both, look, smile, wren, tomas, bowed, up, arm, lines, balloon, arms]);
  const black = put(s.add.rectangle(left - 20, top - 20, 1000, 580, dark).setOrigin(0).setDepth(57).setAlpha(0));
  const inside = [wall, drawing, ...things, balloon, wren, look, smile, tomas, bowed, up, arm];

  /** An arm, from shoulder to hand, bending at the elbow. */
  const limb = (from: [number, number], elbow: [number, number], to: [number, number], size: number, colour: number, skin: number) => {
    // The upper arm, and then the forearm, a little thinner towards the wrist. The shoulder has no edge: it is part of the coat.
    const edge = shade(colour, 0x140a18, 0.4);
    for (const [grow, c, first] of [[1.3, edge, 13], [0, colour, 0]] as const) {
      arms.fillStyle(c);
      for (let i = first; i <= 60; i++) {
        const k = i / 30, [p, q, u] = k < 1 ? [from, elbow, k] : [elbow, to, k - 1];
        arms.fillCircle(mix(p[0], q[0], u), mix(p[1], q[1], u), size + 1.5 - k * 2 + grow);
      }
    }
    const way = Math.sign(to[0] - from[0]);
    arms.fillStyle(skin).fillEllipse(to[0] + way * 7, to[1] + 1, 19, 13).fillEllipse(to[0] + way * 6, to[1] - 5, 11, 6);
    arms.fillStyle(edge).fillEllipse(to[0] - way * 1, to[1], 5, 13);
  };

  // His words, the wait, and what comes after they touch.
  const START = 15.5, ASK = START + 32, WAIT = ASK + 4, COUNT = WAIT + 42;
  let shown = falls, life = 0, waited = 0, ready = false, tapped = false, hinted = false;
  const tap = () => { if (waited > 0.4) tapped = true; };
  addEventListener('pointerdown', tap);
  // The number belongs to Tomas, and then to whoever has been playing him.
  const yours = !falls ? 'Every step of it was you.' : falls === 1 ? 'That was you.' : 'Every one of them was you.';
  const count = (n: number) => (falls ? s.host.words('Tomas went looking for Wren', String(n), n === 1 ? 'time.' : 'times.', false, yours) : s.host.words('Tomas went looking for Wren.', '', '', false, yours));
  const film = (s.film = new Film(COUNT + 35.6, [
    say(1.3, 'end.step'),
    { at: START, run: () => audio.phrase('look') }, say(START + 0.4, 'end.looking'), say(START + 5.8, 'end.little'),
    { at: START + 11.4, run: () => audio.phrase('fall') }, say(START + 12, 'end.falling'), say(START + 17.2, 'end.know'),
    { at: START + 22.6, run: () => audio.phrase('promise') }, say(START + 22.8, 'promise'),
    // Only the clock. Then even that stops.
    say(ASK, 'end.find'),
    { at: WAIT + 0.1, run: () => audio.setMood('still') },
    // Their hands meet.
    { at: WAIT + 1.3, run: () => { audio.phrase('truth'); s.host.buzz('heart'); } },
    // The tune comes home on these words.
    say(WAIT + 10.4, 'end.every'),
    { at: WAIT + 17.5, run: () => audio.phrase('his') },
    { at: WAIT + 29.6, run: () => audio.phrase('wrens') },
    { at: COUNT, run: () => count(falls) },
    { at: COUNT + 4.2, run: () => s.host.lastWords(true) },
    { at: COUNT + 9.8, run: () => s.host.lastWords(false) },
    { at: COUNT + 17, run: () => s.host.words() },
    { at: COUNT + 18, run: () => audio.setMood('room') },
    { at: COUNT + 18.5, run: () => audio.play('door') },
    say(COUNT + 21, 'end.morning'), say(COUNT + 24.8, 'end.ask'),
    // The first line of the game. It was always him who asked.
    say(COUNT + 29.6, 'intro.0'),
    { at: COUNT + 30, run: () => audio.phrase('again') },
  ], (t, secs) => {
    life += secs;
    const time = life + 40, calm = s.calm, gone = ramp(t, 8.6, 10.6), morning = t > COUNT + 17;
    // The game waits for the player to reach out. If nobody does, he manages it by himself.
    if (t >= WAIT && film.hold !== null) {
      waited += secs;
      const held = s.host.controls.read(), any = held.left || held.right || held.jump;
      if (!any && waited > 0.4) ready = true;
      if (waited > 2.4 && !hinted) { hinted = true; s.host.hint('Press any arrow to reach out', 'Tap to reach out', 20); }
      if ((any && ready) || tapped || waited > 14) { film.hold = null; film.locked = !s.host.save.finished; s.host.hint(''); }
    } else if (t > WAIT - 1 && t < WAIT) film.locked = true;
    // He stops, looks at the step, and gets the joke. He laughs, tries to stop, laughs again, and wipes his eye.
    const shake = calm ? 0 : Math.floor(t * (t < 3.5 ? 7.4 : 5.6)) % 2;
    const pose = t < 0.55 ? 'idle' : t < 1.35 ? 'look' : t < 3 ? `laugh${shake}` : t < 3.5 ? 'look' : t < 4.9 ? `chuckle${shake}` : t < 6.3 ? 'wipe' : 'idle';
    s.hero.update({ frame: pose, x, y, face: 1, alpha: 1 - gone }, secs, time, calm);
    // Come closer, so that nobody misses it, and be back before the room appears.
    const near = calm ? 0 : ramp(t, 0.1, 1.9) * (1 - ramp(t, 5.4, 8.3)), lens = 1 + 0.8 * near, hw = 480 / lens, hh = 270 / lens;
    // The camera turns around the two of them, so they never leave the picture.
    const fx = x - BESIDE / 2, fy = y - 30, pull = (1 - 0.7 * near) / lens;
    s.cameras.main.setZoom(RES * lens).centerOn(
      Math.max(left + hw, Math.min(left + 960 - hw, fx + (left + 480 - fx) * pull)), Math.max(top + hh, Math.min(top + 540 - hh, fy + (top + 270 - fy) * pull)));
    s.pal.toward(x - BESIDE, y, secs, 6);
    s.pal.update(secs, time, calm, 1);
    s.pal.alpha(1 - gone);
    // The carnival packs itself away, in the order it was built.
    Object.assign(s.backdrop, { lights: 1 - ramp(t, 4, 7), wheel: 1 - ramp(t, 4.4, 9), rise: 1 - ramp(t, 5, 9.4), poles: 1 - ramp(t, 6.6, 9.6), night: ramp(t, 5, 9) * 0.85 });
    s.draw(1, secs, true);
    room.setAlpha(ramp(t, 8.4, 12.4));

    // It gets dark outside while he talks. When they touch, the room is warm again.
    const truth = morning ? -1 : t - WAIT - 1.2, dusk = morning ? 0 : ramp(t, START - 2, START + 3), touch = morning ? 0 : ramp(t, WAIT, WAIT + 1.3), close = ramp(truth, 0, 3);
    glass.update(morning ? -1 : t - START, truth, dusk, time);
    const tint = shade(shade(0xffffff, 0x8d84ad, dusk), 0xf0cfb8, close * 0.75);
    for (const o of inside) o.setTint(tint);
    lampGlow.setAlpha(dusk * (0.55 + close * 0.35));
    both.setAlpha(close * 0.55 * (morning ? 0 : 1));
    // Slowly nearer, as if we were leaning in too.
    const zoom = calm || morning ? 1 : 1 + 0.12 * ramp(t, START, ASK) + 0.2 * ramp(t, ASK, WAIT + 6);
    room.setScale(zoom).setPosition(left + 480 * (1 - zoom), top + 300 * (1 - zoom));

    const breath = calm ? 0 : Math.sin(time * 1.5), here = morning ? ramp(t, COUNT + 18.5, COUNT + 22.5) : 1;
    // In the morning Wren has only just arrived, and comes in from the door.
    const dx = -150 * (1 - here), seen = morning ? ramp(t, COUNT + 18.5, COUNT + 20.5) : 1, lean = touch * 5;
    const raise = morning ? ramp(t, COUNT + 21, COUNT + 22.4) : Math.max(ramp(t, START, START + 1.4) * (1 - ramp(t, ASK - 6, ASK - 4)), ramp(t, ASK - 0.6, ASK + 0.8));
    const nod = (1 - raise) * -0.2 + breath * 0.008, kind = morning ? 0 : Math.max(ramp(t, START + 16.6, START + 17.6) * (1 - ramp(t, START + 29, START + 31)), ramp(truth, 0.6, 1.8));
    tomas.setScale(1 / RES, (1 + breath * 0.003) / RES);
    wren.setPosition(WREN + dx, FLOOR).setAlpha(seen).setScale(1 / RES, (1 + breath * 0.003) / RES);
    for (const o of [bowed, up]) o.setPosition(TOMAS + 10 - lean * 0.6 - (1 - raise) * 3, FLOOR - 170 + (1 - raise) * 2 - breath * 0.4).setRotation(nod);
    bowed.setAlpha(raise > 0.5 ? 0 : 1); up.setAlpha(raise > 0.5 ? 1 : 0);
    for (const o of [smile, look]) o.setPosition(WREN - 20 + dx + lean * 0.6, FLOOR - 170 - breath * 0.4).setRotation(0.05 + kind * 0.06);
    smile.setAlpha(kind > 0.5 ? seen : 0); look.setAlpha(kind > 0.5 ? 0 : seen);

    // Wren's hand has been open the whole time. His is on his knee, until it is not.
    arms.clear();
    const tremble = calm ? 0 : Math.sin(time * 13) * 0.7 * (1 - touch) * ramp(t, ASK, WAIT), blend = (c: number) => [16, 8, 0].reduce((n, b) => n | (Math.round((((c >> b) & 255) * ((tint >> b) & 255)) / 255) << b), 0);
    if (seen > 0.5) limb([WREN - 27 + dx, FLOOR - 160], [WREN - 3 + dx, FLOOR - 97], [MEET.x - 14 + dx * 0.9, MEET.y + 3], 8, blend(0x8c2f3a), blend(0xdcae8d));
    const hx = mix(TOMAS - 46, MEET.x + 12, touch) + tremble, hy = mix(FLOOR - 106, MEET.y - 2, touch) - Math.sin(touch * Math.PI) * 13;
    limb([TOMAS + 14, FLOOR - 156], [mix(TOMAS + 8, TOMAS - 8, touch), FLOOR - 92], [hx, hy], 9, blend(0x3a2849), blend(0xe2bfa2));

    const sway = calm ? 0 : Math.sin(time * 0.8) * 4;
    balloon.setPosition(728 + sway, 208).setAngle(sway * 0.8);
    // One string, from the knot of the balloon to a bow around the arm of his chair.
    const turn = (sway * 0.8 * Math.PI) / 180, kx = balloon.x - Math.sin(turn) * 33, ky = 208 + Math.cos(turn) * 33, bow = { x: 657, y: FLOOR - 108 };
    lines.clear().lineStyle(1.8, blend(0xfff0d7), 0.95).beginPath().moveTo(kx, ky);
    for (let i = 1; i <= 20; i++) { const k = i / 20; lines.lineTo(mix(kx, bow.x, k) + Math.sin(k * Math.PI) * 12, mix(ky, bow.y, k * (0.72 + 0.28 * k))); }
    lines.strokePath().lineStyle(2.4, blend(0xfff0d7)).lineBetween(bow.x, bow.y, bow.x, bow.y + 23).lineStyle(1.8, blend(0xfff0d7))
      .strokeEllipse(bow.x - 5, bow.y - 2, 10, 6).strokeEllipse(bow.x + 5, bow.y - 2, 10, 6).lineBetween(bow.x, bow.y, bow.x - 5, bow.y + 11).lineBetween(bow.x, bow.y, bow.x + 6, bow.y + 9);
    // The clock stops when they touch.
    const now = Math.min(life, touch > 0 && !morning ? (stopped ??= life) : life), a = (Math.floor(now) / 60) * Math.PI * 2;
    dial.clear().lineStyle(3.2, 0x3a2b3b).lineBetween(196, 150, 196 + 13, 150 + 8).lineStyle(2.4, 0x3a2b3b).lineBetween(196, 150, 196, 129).lineStyle(1.2, 0xb1423f).lineBetween(196, 150, 196 + Math.sin(a) * 23, 150 - Math.cos(a) * 23).fillStyle(0x3a2b3b).fillCircle(196, 150, 2.6);
    black.setAlpha(t < COUNT + 10 ? ramp(t, COUNT - 3.4, COUNT - 0.6) : t < COUNT + 24 ? 1 - ramp(t, COUNT + 18, COUNT + 21) : ramp(t, COUNT + 32.8, COUNT + 35.2));
    // The number rests, and then all of it is forgotten.
    const left_ = Math.round(falls * (1 - ramp(t, COUNT + 10, COUNT + 15)));
    if (falls && t > COUNT + 10 && t < COUNT + 16.5 && left_ !== shown) { shown = left_; count(left_); }
  }, () => { removeEventListener('pointerdown', tap); captions.clear(); s.host.hint(''); s.host.words(); credits(s, done); }));
  let stopped: number | undefined;
  film.hold = WAIT;
  // Nobody should miss this because they were still pressing jump.
  film.locked = !s.host.save.finished;
}

/** The end of Chapter 4. Somebody comes, exactly as they promised. */
export function found(s: RoomScene, done: () => void): void {
  const { audio, captions } = s.host, p = s.sim.state.player, x = p.x + 9, y = p.y + 28;
  s.mode = 'film';
  captions.settle();
  s.pal.show(true);
  s.pal.alpha(1);
  s.pal.place(x - 620, y);
  s.film = new Film(15.5, [
    { at: 5.4, run: () => captions.say('found.1') },
    { at: 8.6, run: () => captions.say('found.2') },
    { at: 11.6, run: () => { audio.play('lantern'); audio.setMood('found'); } },
  ], (t, secs) => {
    const k = Math.min(1, t / 5.2), near = x - 620 + (620 - BESIDE) * (1 - (1 - k) ** 1.6);
    s.pal.toward(near, y, secs, 20);
    const reach = ramp(t, 8.8, 9.8);
    s.hero.update({ frame: t < 9 ? 'idle' : 'rest', x, y, face: t < 1.2 ? 1 : -1 }, secs, t, s.calm);
    s.pal.update(secs, t, s.calm, 1, reach > 0 ? { x: s.pal.x + 5 + (x - 9 - s.pal.x - 5) * reach, y: y - 48 + 28 * reach } : undefined);
    s.palLight = 90 + ramp(t, 0, 5) * 60 + ramp(t, 10, 14) * 420;
    s.aim(secs, true, { x: x - 30 * ramp(t, 1, 6), y: 270 });
    s.cover.setAlpha(ramp(t, 13.6, 15.4));
    s.draw(1, secs, true);
  }, () => { s.film = null; done(); });
  s.film.locked = true;
}
