import { makeTextures, RES } from '../art/textures.ts';
import { PALETTES } from '../art/palettes.ts';
import type { LineId } from '../content/story.ts';
import { TILE } from '../core/room.ts';
import { readTime } from '../ui/captions.ts';
import type { Cue } from './Film.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

/** One moment from each chapter, and what was said there. */
const MOMENTS: { chapter: number; line: LineId }[] = [
  { chapter: 1, line: 'step.start' },
  { chapter: 2, line: 'lake.mirror' },
  { chapter: 3, line: 'watch.took' },
  { chapter: 4, line: 'promise' },
];
/** Each stays until its line has been read. */
const LENGTHS = MOMENTS.map(({ line }) => readTime(line) + 0.9);
const starts = LENGTHS.map((_, i) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0));
export const ECHOES = LENGTHS.reduce((a, b) => a + b, 0);

/**
 * SPOILERS. Four moments the player lived through, seen again. The small figure is
 * there at first, as they remember it. Then it is the old man, and Wren is standing
 * beside him, and always was.
 */
export function echoes(s: RoomScene, left: number, top: number): { cues: (from: number) => Cue[]; update: (t: number, time: number) => void } {
  const views = MOMENTS.map(({ chapter }) => {
    makeTextures(s, chapter);
    const ch = `ch${chapter}`, p = PALETTES[chapter]!, ground = chapter === 2 ? 330 : 420, x = 500;
    const image = (ix: number, iy: number, key: string, size = 1) => s.add.image(ix, iy, key).setOrigin(0.5, 1).setScale(size / RES);
    const colour = (c: string) => parseInt(c.slice(1), 16);
    const box = s.add.container(left, top).setDepth(54).setAlpha(0);
    box.add(s.add.image(-20, -11, `${ch}.sky`).setOrigin(0).setScale(1000 / 960 / RES));
    if (chapter === 1) box.add([image(210, ground, `${ch}.tent.near`, 0.9), image(820, ground, `${ch}.tent.mid`, 0.8), image(690, ground, 'drawing.poster', 0.95)]);
    if (chapter === 2) box.add([image(180, ground + 40, `${ch}.tower`, 0.9), image(800, ground + 60, `${ch}.stall`)]);
    if (chapter === 3) box.add([image(220, ground, `${ch}.tent.mid`, 0.7), image(655, ground + 1, `${ch}.odd.toaster`, 1.1)]);
    if (chapter === 4) box.add(s.add.rectangle(-20, -20, 1000, 580, 0x23252c, 0.72).setOrigin(0));
    // The lake shows who is really standing there, as it always did.
    const water = chapter === 2;
    const old = image(x, ground + 1, 'old.idle', 1.5).setOrigin(0.5, 106 / 112), wren = image(x - 92, ground + 1, 'tall.idle', 1.5).setOrigin(0.5, 106 / 112);
    const small = image(x, ground + 1, 'player.idle', 1.45).setOrigin(0.5, 58 / 62), light = s.add.image(x - 54, ground - 62, 'glow').setScale(3.4 / RES), lamp = image(x - 54, ground - 52, 'lantern', 1.05);
    const mirror = image(x, ground + 60, 'old.idle').setOrigin(0.5, 106 / 112).setScale(1.5 / RES, -1.5 / RES).setAlpha(0.5);
    if (water) box.add([s.add.rectangle(-20, ground + 30, 1000, 260, 0x2c3560).setOrigin(0), mirror]);
    for (let i = water ? 11 : -1; i < (water ? 22 : 33); i++) box.add(s.add.image(i * TILE, ground, `${ch}.top${Math.abs(i) % 2}`).setOrigin(0).setScale(1 / RES));
    if (!water) box.add(s.add.rectangle(-30, ground + TILE, 1020, 200, colour(p.ground)).setOrigin(0));
    box.add([light, wren, lamp, old, small]);
    s.world.push(box);
    return { box, old, wren, small, light, lamp };
  });
  return {
    cues: (from) => MOMENTS.map(({ line }, i) => ({ at: from + starts[i]! + 0.5, run: () => s.host.captions.say(line) })),
    update: (t, time) => views.forEach((v, i) => {
      const EACH = LENGTHS[i]!, k = t - starts[i]!, last = i === views.length - 1;
      // Each one covers the last. The final one gives way to the room again.
      v.box.setVisible(k > 0 && k < EACH + 1.4).setAlpha(ramp(k, 0, 1.1) * (last ? 1 - ramp(k, EACH - 0.4, EACH + 1.2) : 1));
      const truth = ramp(k, 1.7, 3.1), sway = s.calm ? 0 : Math.sin(time * 1.9) * 0.05;
      v.small.setAlpha(1 - truth);
      v.old.setAlpha(truth);
      for (const o of [v.wren, v.lamp]) o.setAlpha(truth);
      v.light.setAlpha(truth * 0.8);
      v.lamp.setRotation(sway);
    }),
  };
}
