import { BESIDE } from '../core/follow.ts';
import { PLAYER } from '../core/sim.ts';
import { TILE } from '../core/room.ts';
import { HOPS } from '../art/textures.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const CHANGE = 3.8, TURN = 6.5, BACK = 13.2, LENGTH = 16.8;
/** True from the moment the player comes over the jetty, on foot or through the air. Nobody may jump past this. */
export function reachesStillWater(s: RoomScene): boolean {
  const { player: p } = s.sim.state, zone = s.sim.def.stillWater;
  return !!zone && p.x + PLAYER.w / 2 > zone[0] * TILE;
}
/** True when both of them stand on the jetty, so the scene can begin. */
export function bothOverStillWater(s: RoomScene): boolean {
  const { player: p } = s.sim.state, x = p.x + PLAYER.w / 2;
  return p.grounded && !s.pal.feet.hop && Math.abs(s.pal.y - p.y - PLAYER.h) < 2 && Math.abs(s.pal.x - x) < 170;
}
/**
 * SPOILER: the water goes still. First it shows them as they look, the small one and the tall one.
 * Then it changes, and shows an old man holding a child's hand. The picture turns over, so that for once
 * the two in the water are the right way up.
 */
export function reflection(s: RoomScene, done: () => void): void {
  const { audio, captions } = s.host, p = s.sim.state.player, x = p.x + PLAYER.w / 2, y = p.y + PLAYER.h;
  const side = s.pal.x <= x ? 1 : -1, beside = x - side * BESIDE, water = s.sim.def.water! * TILE;
  let answered = false;
  s.mode = 'film';
  audio.setMood('hush');
  s.film = new Film(LENGTH, [
    { at: 1.6, run: () => captions.say('home.who') },
    { at: CHANGE, run: () => { audio.play('lantern'); s.fx.ring((x + beside) / 2, water + 12, 1.5, 0.3); } },
    { at: 9.1, run: () => { answered = true; captions.say('home.tall'); } },
    { at: 9.9, run: () => audio.play('bench') },
  ], (t, secs) => {
    const calm = s.calm, near = ramp(t, 0.2, 2.2) * (1 - ramp(t, BACK + 1.9, LENGTH)); // Not before the picture is upright again, or its corners show.
    s.still = ramp(t, 0.3, 2);
    s.truth = ramp(t, CHANGE, CHANGE + 2.4);
    // The child has seen themselves, and cannot keep still.
    s.kidHop = !calm && t > 9.9 && t < 11.5 ? Math.abs(Math.sin(((t - 9.9) / 0.8) * Math.PI)) * HOPS : 0;
    s.pal.toward(beside, y, secs, 5);
    s.pal.update(secs, t, calm, side);
    // They both look down.
    s.hero.update({ frame: t < 0.9 ? 'idle' : 'look', x, y, face: -side as 1 | -1 }, secs, t, calm);
    // Down to the water, and over.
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
