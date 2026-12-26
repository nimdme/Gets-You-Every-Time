import { BESIDE } from '../core/follow.ts';
import { PLAYER } from '../core/sim.ts';
import { TILE } from '../core/room.ts';
import { HOPS } from '../art/textures.ts';
import { WATER } from '../content/cues.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const { CHANGE, TURN, TALL, BACK, END: LENGTH } = WATER;
// counts in the air too, so you can't jump past the scene
export function reachesStillWater(s: RoomScene): boolean {
  const { player: p } = s.sim.state, zone = s.sim.def.stillWater;
  return !!zone && p.x + PLAYER.w / 2 > zone[0] * TILE;
}
export function bothOverStillWater(s: RoomScene): boolean {
  const { player: p } = s.sim.state, x = p.x + PLAYER.w / 2;
  return p.grounded && !s.pal.feet.hop && Math.abs(s.pal.y - p.y - PLAYER.h) < 2 && Math.abs(s.pal.x - x) < 170;
}
export function reflection(s: RoomScene, done: () => void): void {
  const { audio, captions } = s.host, p = s.sim.state.player, x = p.x + PLAYER.w / 2, y = p.y + PLAYER.h;
  const side = s.pal.x <= x ? 1 : -1, beside = x - side * BESIDE, water = s.sim.def.water! * TILE;
  let answered = false;
  s.mode = 'film';
  // the carnival stops, and everybody plays this instead
  audio.setMood('still');
  audio.scene('water', 'hush');
  s.film = new Film(LENGTH, [
    { at: 1.6, run: captions.cue('home.who') },
    { at: CHANGE, run: () => s.fx.ring((x + beside) / 2, water + 12, 1.5, 0.3) },
    { at: TALL, run: () => { answered = true; captions.say('home.tall'); } },
  ], (t, secs) => {
    const calm = s.calm, near = ramp(t, 0.2, 2.2) * (1 - ramp(t, BACK + 1.9, LENGTH)); // wait until the picture is upright again, or you see its corners
    s.still = ramp(t, 0.3, 2);
    s.truth = ramp(t, CHANGE, CHANGE + 2.4);
    s.kidHop = !calm && t > 9.9 && t < 11.5 ? Math.abs(Math.sin(((t - 9.9) / 0.8) * Math.PI)) * HOPS : 0;
    s.pal.toward(beside, y, secs, 5);
    s.pal.update(secs, t, calm, side);
    s.hero.update({ frame: t < 0.9 ? 'idle' : 'look', x, y, face: -side as 1 | -1 }, secs, t, calm);
    const over = ramp(t, TURN, TURN + 2.6) * (1 - ramp(t, BACK, BACK + 2.2));
    s.view.zoom = 1 + (calm ? 0.35 : 0.7 + 0.65 * over) * near;
    s.aim(secs, false, { x: (x + beside) / 2, y: y - 20 + 45 * near + (calm ? 30 : 82) * over });
    s.cameras.main.setRotation(calm ? 0 : Math.PI * over);
    s.draw(1, secs, true);
  }, () => {
    Object.assign(s, { film: null, still: 1, truth: 1, kidHop: 0 });
    s.cameras.main.setRotation(0);
    s.pal.feet.place(beside, y);
    if (!answered) captions.offer('home.tall', true);
    audio.setMood('tune');
    done();
  });
}
