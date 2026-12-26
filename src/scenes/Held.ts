import { TILE } from '../core/room.ts';
import { PLAYER } from '../core/sim.ts';
import type { LineId } from '../content/story.ts';
import { readTime } from '../ui/captions.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const IN = 1.3;

// Everything else goes dark, and the camera stays with the one word that held.
export function held(s: RoomScene, id: string, line: LineId, done: () => void): void {
  const { audio, captions } = s.host, p = s.sim.state.player, b = s.sim.state.blocks.find((q) => q.id === id)!;
  const cx = b.x + b.w / 2, cy = b.y + TILE * 0.45, x = p.x + PLAYER.w / 2, y = p.y + PLAYER.h;
  const others = s.sim.state.blocks.filter((q) => q !== b), length = IN + readTime(line) + 1.6, back = length - 1.5;
  const night = s.add.rectangle(0, 0, 1000, 580, 0x0b0712).setOrigin(0).setDepth(1.6).setAlpha(0);
  const glow = s.add.image(cx, cy, 'glow').setDepth(1.8).setAlpha(0);
  s.world.push(night, glow);
  let waited = 0, spark = 0;
  s.mode = 'film';
  audio.setMood('hush');
  const film = (s.film = new Film(length, [
    { at: IN + 0.05, run: () => { audio.play('bench'); s.fx.spark(cx, cy, 16); } },
  ], (t, secs) => {
    // another line may still be up. Wait for it, so this one gets the silence it needs
    if (film.hold !== null && t >= IN) { waited += secs; if (captions.saying(line) || waited > 12) film.hold = null; }
    const near = ramp(t, 0, IN + 0.5) * (1 - ramp(t, back, length)), lit = ramp(t, IN, IN + 0.9) * (1 - ramp(t, back, length)), calm = s.calm;
    s.view.zoom = 1 + (calm ? 0.45 : 1.15 + 0.12 * ramp(t, IN, back)) * near;
    s.aim(secs, false, { x: x + (cx - x) * near, y: y - 20 + (cy - y + 6) * near });
    night.setPosition(s.view.x - 500, s.view.y - 290).setAlpha(0.42 * near + 0.3 * lit);
    glow.setScale((s.glow.scaleX / 1.5) * (3.4 + (calm ? 0 : Math.sin(t * 2.2) * 0.15))).setAlpha(lit);
    s.shade(id, lit);
    for (const o of others) s.shade(o.id, -near);
    if (lit > 0.5 && !calm && (spark -= secs) < 0) { spark = 0.22; s.fx.spark(b.x + Math.random() * b.w, b.y + 4, 1); }
    s.hero.update({ frame: t < 0.5 ? 'idle' : 'look', x, y, face: p.facing }, secs, t, calm);
    s.draw(1, secs, true);
  }, () => {
    s.film = null;
    night.setVisible(false); glow.setVisible(false);
    // it stays a little warm
    s.shade(id, 0.55);
    for (const o of others) s.shade(o.id, 0);
    audio.setMood('tune');
    done();
  }));
  film.hold = IN;
  // nothing to wait for if it cannot be said
  if (!s.host.tell(line, true)) film.hold = null;
}
