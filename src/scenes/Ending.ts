import type Phaser from 'phaser';
import { PAPER, RES } from '../art/textures.ts';
import { echoes, ECHOES } from './Echoes.ts';
import { HOME } from '../content/oddities.ts';
import type { LineId } from '../content/story.ts';
import { BESIDE } from './Companion.ts';
import { credits } from './Credits.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

/**
 * SPOILERS: the whole ending. The step drops an inch, he laughs, and the carnival
 * folds away into the room where it has been told all along. See docs/STORY.md.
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
  audio.setMood('clock');
  audio.prepare();

  // The room. Everything is placed by its position in the view.
  const { left, top } = s;
  const room = put(s.add.container(left, top).setDepth(52).setAlpha(0));
  const warm = s.add.image(300, 215, 'glow').setScale(9 / RES).setAlpha(0.35);
  const tomas = s.add.image(560, 478, 'home.tomas').setOrigin(0.5, 1).setScale(1 / RES), wren = s.add.image(424, 478, 'home.wren').setOrigin(0.5, 1).setScale(1 / RES);
  const balloon = s.add.image(664, 262, 'balloon').setOrigin(0.5, 0.23).setScale(1.5 / RES);
  const string = s.add.graphics();
  // The first drawing, with its balloon back.
  const drawing = s.add.image(585, 150, 'drawing.us').setScale(0.95 / PAPER.res).setAngle(-2);
  room.add([s.add.image(-16, -9, 'home.room').setOrigin(0).setScale(992 / 960 / RES), warm, drawing,
    // Everything that turned up in the wrong place, back where it lives.
    ...Object.entries(HOME).map(([item, [ix, iy, size]]) => s.add.image(ix, iy, `home.${item}`).setOrigin(0.5, 0.98).setScale(size / RES)),
    string, balloon, tomas, wren]);
  const black = put(s.add.rectangle(left - 20, top - 20, 1000, 580, dark).setOrigin(0).setDepth(57).setAlpha(0));

  let shown = falls, laughed = 0;
  const count = (n: number) => (falls ? s.host.words('You went looking for Wren', String(n), n === 1 ? 'time.' : 'times.') : s.host.words('You never stopped looking for Wren.'));
  // First the room, and a moment to take it in. Then everything he played through, as it really was.
  const MEMORY = 15.5, START = MEMORY + ECHOES + 1.5, COUNT = START + 48.5;
  const memories = echoes(s, left, top);
  s.film = new Film(COUNT + 27, [
    ...memories.cues(MEMORY),
    { at: MEMORY, run: () => audio.setMood('found') },
    { at: MEMORY + ECHOES - 1, run: () => audio.setMood('clock') },
    say(1.3, 'end.step'),
    say(START + 1.5, 'end.looking'), say(START + 6, 'end.little'), say(START + 11, 'end.falling'), say(START + 15.5, 'end.know'),
    say(START + 20, 'end.find'),
    // Only the clock.
    say(START + 28, 'end.every'),
    { at: START + 33, run: () => audio.hum() },
    { at: COUNT, run: () => count(falls) },
    { at: COUNT + 13, run: () => s.host.words() },
    { at: COUNT + 14.5, run: () => audio.play('door') },
    say(COUNT + 17, 'end.morning'), say(COUNT + 21, 'end.again'),
  ], (t, secs) => {
    const time = t + 40, calm = s.calm, gone = ramp(t, 8.6, 10.6);
    // His shoulders shake. He is laughing.
    if (t > 0.7 && t < 3.6 && t - laughed > 0.21) { laughed = t; s.hero.kick(calm ? 0.12 : 0.34); }
    s.hero.update({ frame: 'idle', x, y, face: 1, alpha: 1 - gone }, secs, time, calm);
    s.pal.toward(x - BESIDE, y, secs, 6);
    s.pal.update(secs, time, calm, 1);
    s.pal.alpha(1 - gone);
    // The carnival packs itself away, in the order it was built.
    Object.assign(s.backdrop, { lights: 1 - ramp(t, 4, 7), wheel: 1 - ramp(t, 4.4, 9), rise: 1 - ramp(t, 5, 9.4), poles: 1 - ramp(t, 6.6, 9.6), night: ramp(t, 5, 9) * 0.85 });
    s.draw(1, secs, true);
    memories.update(t - MEMORY, time);
    const morning = ramp(t, COUNT + 14, COUNT + 17.5);
    room.setAlpha(ramp(t, 8.4, 12.4));
    warm.setAlpha(0.3 + morning * 0.5);
    const breath = calm ? 0 : Math.sin(time * 1.5), lean = ramp(t, START + 27, START + 29);
    tomas.setScale(1 / RES, (1 + breath * 0.005) / RES);
    // In the morning Wren has only just arrived, and comes in from the door.
    wren.setScale(1 / RES, (1 + breath * 0.004) / RES).setX(t < COUNT ? 424 + lean * 5 : 424 - 150 * (1 - ramp(t, COUNT + 14.5, COUNT + 18.5))).setAlpha(t < COUNT ? 1 : ramp(t, COUNT + 14.5, COUNT + 16.5));
    const sway = calm ? 0 : Math.sin(time * 0.8) * 5;
    balloon.setPosition(664 + sway, 262).setAngle(sway);
    string.clear().lineStyle(1.4, 0xfff0d7, 0.8).lineBetween(664 + sway, 330, 630, 396);
    black.setAlpha(t < COUNT + 6 ? ramp(t, COUNT - 3, COUNT - 0.6) : t < COUNT + 20 ? 1 - ramp(t, COUNT + 14, COUNT + 17) : ramp(t, COUNT + 24.2, COUNT + 26.6));
    // The number rests, and then all of it is forgotten.
    const now = Math.round(falls * (1 - ramp(t, COUNT + 6, COUNT + 11)));
    if (falls && t > COUNT + 6 && t < COUNT + 12.5 && now !== shown) { shown = now; count(now); }
  }, () => { captions.clear(); s.host.words(); credits(s, done); });
  // Nobody should miss this because they were still pressing jump.
  s.film.locked = !s.host.save.finished;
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
