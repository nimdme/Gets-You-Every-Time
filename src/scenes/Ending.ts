import type Phaser from 'phaser';
import { CALENDAR, PAPER, RES } from '../art/textures.ts';
import { HELLO, LAST, TALK_DAY, VISITS, type Sky, type Visit } from '../content/cues.ts';
import { HOME } from '../content/oddities.ts';
import type { LineId } from '../content/story.ts';
import { BESIDE } from './Companion.ts';
import { credits } from './Credits.ts';
import { opening } from './Intro.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';
import { windowGlass } from './Window.ts';

const FLOOR = 480, TOMAS = 580, WREN = 384, MEET = { x: 479, y: 397 };
const LIGHT: Record<Sky, number> = { sun: 0xffffff, leaves: 0xffe9cf, snow: 0xe9eefb, rain: 0xc6c4d8 };
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// where the calendar stands, and how many pages are seen to turn between two visits
const DATE = { x: 882, y: 399 }, PAGES = 4;
const days = ([month, day]: readonly [number, number]) => (month - 1) * 30.4 + day;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const shade = (a: number, b: number, k: number) => [16, 8, 0].reduce((n, s) => n | (Math.round(mix((a >> s) & 255, (b >> s) & 255, k)) << s), 0);

export function ending(s: RoomScene, falls: number, done: () => void): void {
  const { audio, captions } = s.host;
  const say = (at: number, line: LineId) => ({ at, run: captions.cue(line) });
  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const p = s.sim.state.player, x = p.x + 9, y = p.y + 28, dark = 0x0b0712;
  s.mode = 'film';
  s.staged = true;
  s.balloon.setVisible(false);
  captions.clear();
  captions.names = true;
  audio.setMood('room');
  audio.prepare();

  const { left, top } = s;
  const room = put(s.add.container(left, top).setDepth(52).setAlpha(0));
  const image = (key: string, ix: number, iy: number, size = 1) => s.add.image(ix, iy, key).setScale(size / RES);
  const glass = windowGlass(s, falls);
  const person = (key: string, at: number) => image(key, at, FLOOR).setOrigin(0.5, 1);
  const head = (key: string, hx: number, hy: number, neck: number) => image(key, hx, hy).setOrigin(neck / 90, 78 / 90);
  const tomas = person('home.tomas', TOMAS), wren = person('home.wren', WREN), arm = person('home.arm', TOMAS);
  const bowed = head('home.tomas.head', TOMAS + 10, FLOOR - 170, 48), up = head('home.tomas.look', TOMAS + 10, FLOOR - 170, 48).setAlpha(0);
  const smile = head('home.wren.head', WREN - 20, FLOOR - 170, 40), look = head('home.wren.look', WREN - 20, FLOOR - 170, 40);
  const drawing = s.add.image(832, 176, 'drawing.us').setScale(0.86 / PAPER.res).setAngle(-2);
  const balloon = image('home.balloon', 728, 208, 1.45).setOrigin(0.5, 0.42), lines = s.add.graphics(), arms = s.add.graphics(), dial = s.add.graphics();
  const lampGlow = image('glow', 216, 344, 2.6), both = image('glow', MEET.x, MEET.y - 30, 5).setAlpha(0);
  const wall = image('home.room', -16, -9).setOrigin(0).setScale(992 / 960 / RES);
  const things = Object.entries(HOME).map(([item, [ix, iy, size]]) => image(`home.${item}`, ix, iy, size).setOrigin(0.5, 0.98));
  const calendar = image('home.calendar', DATE.x, DATE.y).setOrigin(0.5, 1), rings = DATE.y - CALENDAR.h + 8, sheet = { w: CALENDAR.w - 10, h: CALENDAR.h - 14, band: 14 };
  // A page with its own month and day, hanging from the rings. One lies still, the other turns over in front of it
  const leaf = () => {
    const box = s.add.container(DATE.x, rings), paper = s.add.graphics();
    const print = (size: number, colour: string, y: number) => s.add.text(0, y, '', { fontFamily: 'Alegreya, Georgia, serif', fontStyle: 'bold', fontSize: `${size}px`, color: colour, resolution: RES * 2 }).setOrigin(0.5);
    const month = print(11, '#fff3dc', sheet.band / 2 - 0.5), date = print(27, '#33253a', sheet.band + (sheet.h - sheet.band) / 2 - 1.5);
    box.add([paper, month, date]);
    return { box, show([m, d]: readonly [number, number], tint: number, blend: (c: number) => number, dim: number): void {
      const shadow = (c: number) => shade(blend(c), 0x2a1c30, dim);
      paper.clear().fillStyle(shadow(0xefe4d0)).fillRect(-sheet.w / 2, 0, sheet.w, sheet.h).fillStyle(shadow(0xa65a55)).fillRect(-sheet.w / 2, 0, sheet.w, sheet.band).lineStyle(1, shadow(0xc9b8a4)).lineBetween(-sheet.w / 2, sheet.h - 0.5, sheet.w / 2, sheet.h - 0.5);
      month.setText(MONTHS[m - 1]!).setTint(tint); date.setText(`${d}`).setTint(tint);
    } };
  };
  const lying = leaf(), turning = leaf(), loops = s.add.graphics();
  wall.setPosition(0, 0).setScale(1 / RES);
  const edge = s.add.rectangle(-60, -60, 1080, 660, 0x5a4655).setOrigin(0);
  room.add([edge, glass.box, wall, dial, drawing, ...things, calendar, lying.box, turning.box, loops, lampGlow, both, look, smile, wren, tomas, bowed, up, arm, lines, balloon, arms]);
  const black = put(s.add.rectangle(left - 20, top - 20, 1000, 580, dark).setOrigin(0).setDepth(57).setAlpha(0));
  const eyes = put(s.add.rectangle(left - 20, top - 20, 1000, 580, dark).setOrigin(0).setDepth(64).setAlpha(0));
  const inside = [wall, drawing, ...things, calendar, balloon, wren, look, smile, tomas, bowed, up, arm];

  const limb = (from: [number, number], elbow: [number, number], to: [number, number], size: number, colour: number, skin: number) => {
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

  // Three mornings with the same first words, and all the visits in between, one fading into the next through the seasons.
  // On the third he asks for the story, and this time it is plain who is asking. Then the first picture of the game comes back.
  const { START, ASK, WAIT, TRUTH, COUNT, MORNING, DAYS, STORY, END } = LAST, talk = DAYS[2] + HELLO;
  const shot = opening(s, true);
  // The visit that is ending. It is drawn again every frame, so its rain keeps falling while it fades.
  const fine = s.sharp, before = put(s.add.renderTexture(left, top, 960 * fine, 540 * fine).setOrigin(0).setScale(1 / fine).setDepth(53).setVisible(false));
  let telling = false;
  let shown = falls, life = 0, waited = 0, ready = false, tapped = false, hinted = false;
  const tap = () => { if (waited > 0.4) tapped = true; };
  addEventListener('pointerdown', tap);
  const yours = !falls ? 'Every step of it was you.' : falls === 1 ? 'That was you.' : 'Every one of them was you.';
  const count = (n: number) => (falls ? s.host.words('Grandpa Tomas went looking for Wren', String(n), `${n === 1 ? 'time' : 'times'} in his memories.`, false, yours) : s.host.words('Grandpa Tomas went looking for Wren in his memories.', '', '', false, yours));
  const film = (s.film = new Film(END, [
    say(1.3, 'end.step'),
    { at: LAST.ROOM, run: () => audio.scene('looking') },
    say(START + 0.4, 'end.looking'), say(START + 5.8, 'end.little'), say(START + 12, 'end.falling'), say(START + 17.2, 'end.know'), say(START + 22.8, 'promise'),
    say(ASK, 'end.find'),
    // They touch, and the clock stops. The music does not: it goes on under the first bar of the next piece, on the same chord
    { at: WAIT + 0.1, run: () => audio.setMood('still') },
    { at: TRUTH, run: () => { audio.scene('found', undefined, 3); s.host.buzz('heart'); } },
    say(LAST.EVERY, 'end.every'),
    { at: COUNT, run: () => count(falls) },
    { at: COUNT + 4.2, run: () => s.host.lastWords(true) },
    { at: COUNT + 9.8, run: () => s.host.lastWords(false) },
    { at: MORNING, run: () => { s.host.words(); audio.setMood('room'); audio.scene('mornings'); } },
    ...DAYS.flatMap((day) => [{ at: day + 0.3, run: () => audio.play('door') }, say(day + HELLO, 'end.morning')]),
    say(talk + 3.4, 'end.ask'), say(talk + 7.9, 'end.yours'), say(talk + 12.5, 'end.tell'),
    say(talk + 16.6, 'intro.0'), say(talk + 21.6, 'intro.1'),
    say(STORY + 4.4, 'intro.2'),
    ...[5, 6, 7, 8, 9, 10].map((n) => ({ at: STORY + n, run: () => audio.play('rain') })),
  ], (t, secs) => {
    life += secs;
    s.bright = t > MORNING && t < STORY - 1;
    const time = life + 40, calm = s.calm, gone = ramp(t, 8.6, 10.6), morning = t > MORNING, n = Math.max(0, VISITS.findLastIndex((v) => t >= v.at));
    // if they don't press anything, carry on anyway
    if (t >= WAIT && film.hold !== null) {
      if (!waited) audio.scene('waiting');
      waited += secs;
      const held = s.host.controls.read(), any = held.left || held.right || held.jump;
      if (!any && waited > 0.4) ready = true;
      if (waited > 2.4 && !hinted) { hinted = true; s.host.hint('Press any arrow to reach out', 'Tap to reach out', 20); }
      if ((any && ready) || tapped || waited > 14) { film.hold = null; film.locked = !s.host.save.finished; s.host.hint(''); }
    } else if (t > WAIT - 1 && t < WAIT) film.locked = true;
    const shake = calm ? 0 : Math.floor(t * (t < 3.5 ? 7.4 : 5.6)) % 2;
    const pose = t < 0.55 ? 'idle' : t < 1.35 ? 'look' : t < 3 ? `laugh${shake}` : t < 3.5 ? 'look' : t < 4.9 ? `chuckle${shake}` : t < 6.3 ? 'wipe' : 'idle';
    if (!telling) s.hero.update({ frame: pose, x, y, face: 1, alpha: 1 - gone }, secs, time, calm);
    const near = calm ? 0 : ramp(t, 0.1, 1.9) * (1 - ramp(t, 5.4, 8.3)), lens = 1 + 0.8 * near, hw = 480 / lens, hh = 270 / lens;
    const fx = x - BESIDE / 2, fy = y - 30, pull = (1 - 0.7 * near) / lens;
    s.cameras.main.setZoom(RES * lens).centerOn(
      Math.max(left + hw, Math.min(left + 960 - hw, fx + (left + 480 - fx) * pull)), Math.max(top + hh, Math.min(top + 540 - hh, fy + (top + 270 - fy) * pull)));
    s.pal.toward(x - BESIDE, y, secs, 6);
    s.pal.update(secs, time, calm, 1);
    s.pal.alpha(1 - gone);
    Object.assign(s.backdrop, { lights: 1 - ramp(t, 4, 7), wheel: 1 - ramp(t, 4.4, 9), rise: 1 - ramp(t, 5, 9.4), poles: 1 - ramp(t, 6.6, 9.6), night: ramp(t, 5, 9) * 0.85 });
    s.draw(1, secs, true);
    room.setAlpha(ramp(t, 8.4, 12.4));

    const paint = (today: Visit) => {
      const day = today.at, final = morning && today === VISITS.at(-1);
      const truth = morning ? -1 : t - WAIT - 1.2, dusk = morning ? today.dusk ?? 0 : ramp(t, START - 2, START + 3), touch = morning ? today.touch ?? 0 : ramp(t, WAIT, WAIT + 1.3), close = ramp(truth, 0, 3);
      glass.update(morning ? -1 : t - START, truth, dusk, time, morning ? today.sky : 'plain');
      const tint = morning ? shade(LIGHT[today.sky], 0x8d84ad, dusk) : shade(shade(0xffffff, 0x8d84ad, dusk), 0xf0cfb8, close * 0.75);
      for (const o of inside) o.setTint(tint);
      lampGlow.setAlpha(Math.max(dusk * (0.55 + close * 0.35), morning && today.sky === 'rain' ? 0.6 : 0));
      both.setAlpha(close * 0.55 * (morning ? 0 : 1));
      const zoom = calm ? 1 : morning ? 1 + 0.24 * ramp(t, talk + 6, STORY) : 1 + 0.12 * ramp(t, START, ASK) + 0.2 * ramp(t, ASK, WAIT + 6) + 0.14 * ramp(t, LAST.EVERY, COUNT);
      room.setScale(zoom).setPosition(left + 480 * (1 - zoom), top + 300 * (1 - zoom));

      const breath = calm ? 0 : Math.sin(time * 1.5);
      const lean = touch * 5;
      const raise = morning ? (today.says ? ramp(t, day + HELLO, day + HELLO + 1.2) : today.up ?? 0) : Math.max(ramp(t, START, START + 1.4) * (1 - ramp(t, ASK - 6, ASK - 4)), ramp(t, ASK - 0.6, ASK + 0.8));
      const nod = (1 - raise) * -0.2 + breath * 0.008, kind = morning ? (final ? ramp(t, talk + 7.4, talk + 8.2) : today.smile ? 1 : 0) : Math.max(ramp(t, START + 16.6, START + 17.6) * (1 - ramp(t, START + 29, START + 31)), ramp(truth, 0.6, 1.8));
      tomas.setScale(1 / RES, (1 + breath * 0.003) / RES);
      wren.setPosition(WREN, FLOOR).setScale(1 / RES, (1 + breath * 0.003) / RES);
      for (const o of [bowed, up]) o.setPosition(TOMAS + 10 - lean * 0.6 - (1 - raise) * 3, FLOOR - 170 + (1 - raise) * 2 - breath * 0.4).setRotation(nod);
      bowed.setAlpha(raise > 0.5 ? 0 : 1); up.setAlpha(raise > 0.5 ? 1 : 0);
      for (const o of [smile, look]) o.setPosition(WREN - 20 + lean * 0.6, FLOOR - 170 - breath * 0.4).setRotation(0.05 + kind * 0.06);
      smile.setAlpha(kind > 0.5 ? 1 : 0); look.setAlpha(kind > 0.5 ? 0 : 1);

      arms.clear();
      const tremble = calm ? 0 : Math.sin(time * 13) * 0.7 * (1 - touch) * ramp(t, ASK, WAIT), blend = (c: number) => [16, 8, 0].reduce((n, b) => n | (Math.round((((c >> b) & 255) * ((tint >> b) & 255)) / 255) << b), 0);
      limb([WREN - 27, FLOOR - 160], [WREN - 3, FLOOR - 97], [MEET.x - 14, MEET.y + 3], 8, blend(0x8c2f3a), blend(0xdcae8d));
      const hx = mix(TOMAS - 46, MEET.x + 12, touch) + tremble, hy = mix(FLOOR - 106, MEET.y - 2, touch) - Math.sin(touch * Math.PI) * 13;
      limb([TOMAS + 14, FLOOR - 156], [mix(TOMAS + 8, TOMAS - 8, touch), FLOOR - 92], [hx, hy], 9, blend(0x3a2849), blend(0xe2bfa2));

      const sway = calm ? 0 : Math.sin(time * 0.8) * 4;
      balloon.setPosition(728 + sway, 208).setAngle(sway * 0.8);
      const turn = (sway * 0.8 * Math.PI) / 180, kx = balloon.x - Math.sin(turn) * 33, ky = 208 + Math.cos(turn) * 33, bow = { x: 657, y: FLOOR - 108 };
      lines.clear().lineStyle(1.8, blend(0xfff0d7), 0.95).beginPath().moveTo(kx, ky);
      for (let i = 1; i <= 20; i++) { const k = i / 20; lines.lineTo(mix(kx, bow.x, k) + Math.sin(k * Math.PI) * 12, mix(ky, bow.y, k * (0.72 + 0.28 * k))); }
      lines.strokePath().lineStyle(2.4, blend(0xfff0d7)).lineBetween(bow.x, bow.y, bow.x, bow.y + 23).lineStyle(1.8, blend(0xfff0d7))
        .strokeEllipse(bow.x - 5, bow.y - 2, 10, 6).strokeEllipse(bow.x + 5, bow.y - 2, 10, 6).lineBetween(bow.x, bow.y, bow.x - 5, bow.y + 11).lineBetween(bow.x, bow.y, bow.x + 6, bow.y + 9);
      // The calendar is never part of the fade, or two dates would show through each other: both pictures get the same pages.
      const c = morning ? n : 0, was = VISITS[c - 1]?.date ?? TALK_DAY, to = VISITS[c]!, start = days(was), ahead = (days(to.date) - start + 365) % 365;
      const pages = Math.min(PAGES, Math.ceil(ahead)), since = morning ? t - to.at - (c ? 0.1 : 1.5) : 0, long = 0.25 + pages * 0.42;
      const turned = calm ? (since > 0 ? pages : 0) : pages * Math.max(0, Math.min(1, since / long)), page = Math.min(pages, Math.floor(turned)), k = turned - page, over = k * k * (3 - 2 * k);
      const dateAt = (i: number): readonly [number, number] => {
        if (i <= 0) return was;
        if (i >= pages) return to.date;
        const d = (start + (ahead * i) / pages) % 365;
        return [Math.floor(d / 30.4) % 12 + 1, Math.max(1, Math.min(28, Math.ceil(d % 30.4)))];
      };
      // it lifts from the bottom and goes over the rings. The page behind it lies in its shadow until then
      const lift = Math.cos(over * Math.PI * 0.62);
      lying.show(dateAt(over ? page + 1 : page), tint, blend, over ? 0.3 * Math.max(0, lift) : 0);
      turning.box.setVisible(over > 0 && lift > 0.02).setScale(1 + 0.1 * Math.sin(over * Math.PI), Math.max(0.02, lift));
      if (turning.box.visible) turning.show(dateAt(page), tint, blend, 0.32 * (1 - lift));
      loops.clear();
      // its back shows above the rings for a moment, and sinks away behind them
      const back = lift <= 0.02 ? 9 * Math.sin(Math.max(0, (over - 0.806) / 0.194) * Math.PI) : 0;
      if (back > 0.3) loops.fillStyle(blend(0xd8c9b2)).fillRect(DATE.x - sheet.w / 2, rings - back, sheet.w, back);
      loops.lineStyle(2, blend(0xd9b48f));
      for (const x of [-10, 10]) loops.beginPath().arc(DATE.x + x, rings - 1, 4, Math.PI * 0.9, Math.PI * 2.1).strokePath();
      const now = Math.min(life, touch > 0 && !morning ? (stopped ??= life) : life), a = (Math.floor(now) / 60) * Math.PI * 2;
      const [hour, minute] = morning ? today.clock : [4, 0], ha = ((hour + minute / 60) / 6) * Math.PI, ma = (minute / 30) * Math.PI;
      dial.clear().lineStyle(3.2, 0x3a2b3b).lineBetween(196, 150, 196 + Math.sin(ha) * 15.3, 150 - Math.cos(ha) * 15.3).lineStyle(2.4, 0x3a2b3b).lineBetween(196, 150, 196 + Math.sin(ma) * 21, 150 - Math.cos(ma) * 21).lineStyle(1.2, 0xb1423f).lineBetween(196, 150, 196 + Math.sin(a) * 23, 150 - Math.cos(a) * 23).fillStyle(0x3a2b3b).fillCircle(196, 150, 2.6);
    };
    const visit = VISITS[n]!, fading = morning && n > 0 && t < visit.at + visit.fade;
    before.setVisible(fading);
    if (fading) {
      paint(VISITS[n - 1]!);
      const { x: rx, y: ry, scaleX: size } = room;
      room.setPosition((rx - left) * fine, (ry - top) * fine).setScale(size * fine);
      before.clear().draw(room).render();
      before.setAlpha(1 - ramp(t, visit.at, visit.at + visit.fade));
    }
    paint(visit);
    // it never goes dark in between, only when he closes his eyes
    const dawn = ramp(t, MORNING, MORNING + 2.2) * (1 - ramp(t, STORY - 2.6, STORY - 0.2));
    black.setAlpha(morning ? 1 - dawn : ramp(t, COUNT - 3.4, COUNT - 0.6));
    // eyes closed: the dark room, the drawing, the balloon and the door, as at the very start. But this time it is him in the chair
    if (t >= STORY) {
      if (!telling) { telling = true; s.hero.setVisible(false); s.balloon.setDepth(63).setVisible(true); s.stage.setVisible(true); s.keepsake.setTexture('drawing.empty').setVisible(true); }
      s.stage.clear();
      shot(6.6 + (t - STORY) * 0.52, secs, left, top);
      const lids = Math.max(1 - ramp(t, STORY, STORY + 2.2), ramp(t, END - 3.2, END - 0.8));
      s.stage.setAlpha(1);
      eyes.setAlpha(lids);
    }
    const left_ = Math.round(falls * (1 - ramp(t, COUNT + 10, COUNT + 15)));
    if (falls && t > COUNT + 10 && t < COUNT + 16.5 && left_ !== shown) { shown = left_; count(left_); }
  }, () => { removeEventListener('pointerdown', tap); captions.clear(); s.host.hint(''); s.host.words();
    s.bright = false;
    s.stage.setVisible(false).clear(); s.keepsake.setVisible(false); s.paperGlow.setVisible(false); s.hero.setDepth(10); s.balloon.setDepth(5);
    credits(s, falls, done);
  }));
  let stopped: number | undefined;
  film.hold = WAIT;
  film.locked = !s.host.save.finished;
}

export function found(s: RoomScene, done: () => void): void {
  const { audio, captions } = s.host, p = s.sim.state.player, x = p.x + 9, y = p.y + 28;
  s.mode = 'film';
  captions.settle();
  s.pal.show(true);
  s.pal.alpha(1);
  s.pal.place(x - 620, y);
  s.film = new Film(15.5, [
    { at: 5.4, run: captions.cue('found.1') },
    { at: 8.6, run: captions.cue('found.2') },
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
