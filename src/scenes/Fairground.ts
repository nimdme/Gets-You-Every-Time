import type Phaser from 'phaser';
import { PAPER, RES } from '../art/textures.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

type Put = <T extends Phaser.GameObjects.GameObject>(o: T) => T;
const ROPE = 0xa9875d, DARK = 0x1f1429, CREAM = 0xfbe6c2, RED = 0x7c2836, WARM = 0xffdf9a;

export interface Board { sway: (t: number) => { y: number }; update: (t: number, time: number, fall: number, subAt: number, rung: number) => void; destroy: () => void }

// A painted board on two ropes, with bulbs round the edge, and a ribbon under it. The letters are put on by the credits,
// because they have a life of their own. plain: no board and no bulbs, where the jokes stop
export function fairBoard(s: RoomScene, put: Put, { x, y, wide, size, sub, plain }: { x: number; y: number; wide: number; size: number; sub: string; plain: boolean }): Board {
  const w = wide + size * 1.15, h = size * 1.5, own: Phaser.GameObjects.GameObject[] = [], keep: Put = (o) => { own.push(o); return put(o); };
  const halo = keep(s.add.image(x, y, 'glow').setScale((w / 62) / RES, (plain ? 4 : 3) / RES).setDepth(3.5).setAlpha(0));
  const ropes = keep(s.add.graphics().setDepth(4.8)), body = keep(s.add.graphics().setDepth(5)), lamps = keep(s.add.graphics().setDepth(5.2)), ribbon = keep(s.add.graphics().setDepth(5.5));
  const words = keep(s.add.text(x, 0, sub, { fontFamily: 'Alegreya, Georgia, serif', fontStyle: 'italic 500', fontSize: '23px', color: plain ? '#fff3dc' : '#4a1f2e', ...(plain && { stroke: '#1f1429', strokeThickness: 5 }), align: 'center', resolution: RES }).setOrigin(0.5, plain ? 0 : 0.5).setDepth(5.7).setAlpha(0));
  const bulbs: [number, number][] = [];
  if (!plain) {
    body.fillStyle(DARK, 0.5).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 14).fillStyle(CREAM).fillRoundedRect(-w / 2, -h / 2, w, h, 14).fillStyle(RED).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 11).lineStyle(1.6, 0xe0a83a, 0.8).strokeRoundedRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 6);
    // one after another, all the way round
    const iw = w - 20, ih = h - 20, nx = Math.round(iw / 25), ny = Math.max(2, Math.round(ih / 25));
    for (let i = 0; i < nx; i++) bulbs.push([-iw / 2 + (i / nx) * iw, -ih / 2]);
    for (let i = 0; i < ny; i++) bulbs.push([iw / 2, -ih / 2 + (i / ny) * ih]);
    for (let i = 0; i < nx; i++) bulbs.push([iw / 2 - (i / nx) * iw, ih / 2]);
    for (let i = 0; i < ny; i++) bulbs.push([-iw / 2, ih / 2 - (i / ny) * ih]);
  }
  // it comes down on its ropes and bounces a little
  const sway = (t: number) => ({ y: s.calm || plain ? 0 : -(y + h) * Math.max(0, 1 - ramp(t, 0, 0.42)) + 13 * Math.exp(-Math.max(0, t - 0.4) * 4.5) * Math.sin(Math.max(0, t - 0.4) * 13) });
  return {
    sway,
    update(t, time, fall, subAt, rung) {
      const calm = s.calm, at = y + sway(t).y + fall, on = calm ? ramp(t, 0, 0.8) : 1, read = ramp(t, subAt, subAt + 0.8);
      halo.setPosition(x, at).setAlpha((plain ? 0.75 : 0.5) * ramp(t, 0.8, 2.2));
      if (plain) { words.setPosition(x, y + 34).setAlpha(read); return; }
      for (const o of [body, lamps]) o.setPosition(x, at).setAlpha(on);
      ropes.clear().lineStyle(2.6, ROPE, on);
      for (const side of [-0.38, 0.38]) ropes.lineBetween(x + side * w, s.top - 20, x + side * w, at - h / 2 + 3);
      lamps.clear();
      const flash = rung > 0 ? Math.max(0, 1 - rung / 1.4) : 0;
      bulbs.forEach(([bx, by], i) => {
        const lit = ramp(t, 0.7 + i * 0.022, 0.8 + i * 0.022), chase = calm ? 0.85 : 0.55 + 0.45 * Math.max(0, Math.sin(time * 5 - i * 1.05));
        lamps.fillStyle(DARK, 0.55).fillCircle(bx, by, 4.6).fillStyle(lit > 0 ? 0xfff3d0 : 0x8d6a5c, 0.45 + 0.55 * lit * Math.max(chase, flash)).fillCircle(bx, by, 3.2 + flash);
        if (lit > 0) lamps.fillStyle(WARM, 0.2 * lit * Math.max(chase, flash)).fillCircle(bx, by, 7.5 + flash * 3);
      });
      // the ribbon rolls out from the middle
      const rw = (words.width + 44) * read, ry = at + h / 2 + 17;
      ribbon.clear();
      if (sub && read > 0.02) {
        ribbon.fillStyle(0xd9b48f).fillPoints([[-rw / 2 - 20 * read, -9], [-rw / 2 + 12, -9], [-rw / 2 + 12, 21], [-rw / 2 - 20 * read, 21], [-rw / 2 - 8 * read, 6]].map(([a, b]) => ({ x: x + a!, y: ry + b! })) as Phaser.Math.Vector2[], true)
          .fillPoints([[rw / 2 + 20 * read, -9], [rw / 2 - 12, -9], [rw / 2 - 12, 21], [rw / 2 + 20 * read, 21], [rw / 2 + 8 * read, 6]].map(([a, b]) => ({ x: x + a!, y: ry + b! })) as Phaser.Math.Vector2[], true)
          .fillStyle(0xfbe6c2).fillRect(x - rw / 2, ry - 16, rw, 32).lineStyle(1.4, 0xc8453f, 0.7).lineBetween(x - rw / 2, ry - 12, x + rw / 2, ry - 12).lineBetween(x - rw / 2, ry + 12, x + rw / 2, ry + 12);
      }
      words.setPosition(x, ry - 1).setAlpha(ramp(read, 0.65, 1));
    },
    destroy() { for (const o of own) o.destroy(); },
  };
}

// One drawing, pegged to a line between two posts. It turns to them as they come by.
export function drawingLine(s: RoomScene, put: Put, x: number, y: number, id: 'build' | 'poster' | 'hat' | 'wheel' | 'torn' | 'outline' | 'new'): (walker: number, time: number) => void {
  const line = put(s.add.graphics().setDepth(2)), page = put(s.add.container(x, y).setDepth(3)), wide = id === 'poster' ? 130 : PAPER.w;
  const sheet = (key: string) => s.add.image(0, 0, key).setOrigin(0.5, 0.02).setScale(1 / RES);
  page.add(sheet(`drawing.${id}`));
  // somebody has mended it
  if (id === 'torn') { const tape = s.add.graphics(); for (const [ty, turn] of [[24, 0.12], [58, -0.16], [92, 0.08]] as const) { const dx = Math.cos(turn) * 17, dy = Math.sin(turn) * 17; tape.lineStyle(9, 0xf2dfa8, 0.82).lineBetween(-2 - dx, ty - dy, -2 + dx, ty + dy); } page.add([sheet('drawing.torn.off'), tape]); }
  const pegs = s.add.graphics().fillStyle(0xc98d4b);
  for (const side of [-0.34, 0.34]) pegs.fillRoundedRect(side * wide - 3, -9, 6, 17, 2);
  page.add(pegs);
  line.lineStyle(2, ROPE, 0.9).beginPath().moveTo(x - 118, y - 26);
  for (let i = 1; i <= 16; i++) { const k = i / 16; line.lineTo(x - 118 + 236 * k, y - 26 + Math.sin(k * Math.PI) * 24); }
  line.strokePath().lineStyle(4, 0x33213d).lineBetween(x - 118, y - 32, x - 118, 420).lineBetween(x + 118, y - 32, x + 118, 420);
  return (walker, time) => {
    const seen = Math.abs(walker - x) < 1000, near = ramp(Math.abs(walker - x), 330, 90);
    line.setVisible(seen); page.setVisible(seen);
    if (seen) page.setScale(0.86 + near * 0.22).setRotation(s.calm ? 0 : Math.sin(time * 1.5 + x) * 0.045);
  };
}
