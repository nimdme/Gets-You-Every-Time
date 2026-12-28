import type Phaser from 'phaser';
import { AHEAD, PACE, PARADE, SPEED, STOPS, walked, type Stop } from '../content/cues.ts';
import { HOPS, NOW, PAPER, RES, sketch, WALK_FRAMES, WHEEL } from '../art/textures.ts';
import { build, TILE } from '../core/room.ts';
import type { RoomDef } from '../core/types.ts';
import { ducksAct, floorAct, gloveAct, TUCKED, type Cast } from './Acts.ts';
import { BESIDE } from './Companion.ts';
import { drawingLine, fairBoard, type Board } from './Fairground.ts';
import { Film, ramp } from './Film.ts';
import { LIT, makersSign } from './Maker.ts';
import type { RoomScene } from './RoomScene.ts';

// They set out as they are today. The first tent turns them into the two the player knows, for the parade.
// The last one turns those into Tomas and the small Wren he was looking for.
const GROUND = 14 * TILE, TILES = 420;
const PATH: RoomDef = { id: 'again-tomorrow', chapter: 1, map: build(TILES, 18, [[4, 13, 1, 'P'], [0, 14, TILES, '#', 4], [TILES - 1, 0, 1, 'B']]), traps: [] };
// seconds after the first step, like everything in PARADE
const { DAWN } = PARADE;
// What Wren says on the way to the first tent. The piano has eight bars until then: the strings come in on the fifth,
// under the answer, and the fiddle on the sixth, under the one word nobody could say before. The tent must not reach the words.
const SAID = 4, ANSWER = DAWN * 4 / 8, NAMED = DAWN * 5 / 8, HUSH = DAWN - 3.5;
// how big they are today, and how far before its name the bell stands
const TODAY = 0.94, BELL = 236;
const [DUCKS, ADMIRAL, GLOVE, WALTZ, TOMAS] = [2, 3, 4, 7, 9];
// when it starts to rain toast, once the ducks have been heard
const TOAST = 4.9;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const bounce = (k: number) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) { k -= 1.5 / d; return n * k * k + 0.75; } if (k < 2.5 / d) { k -= 2.25 / d; return n * k * k + 0.9375; } k -= 2.625 / d; return n * k * k + 0.984375; };
const spring = (k: number) => (k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

interface Letter { o: Phaser.GameObjects.Text; x: number; y: number; vx: number; spin: number }
interface Live extends Stop { x: number; since: number; letters: Letter[]; board: Board | null; props: (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle)[]; done: Set<string> }

export function credits(s: RoomScene, falls: number, finished: () => void): void {
  const { audio, captions } = s.host, calm = s.calm;
  s.host.read('');
  s.load_(PATH, 0);
  s.staged = true;
  s.mode = 'film';
  s.backdrop.wrap = true;
  // the last chord may ring on into the field
  audio.quiet(3);
  audio.readyFireworks();
  audio.setMood('clock');
  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const from = s.startX(PATH), y = GROUND;
  const stops: Live[] = STOPS.map((stop, i) => { const x = from + PARADE.stops[i]!; return { ...stop, x, since: -1, letters: [], board: null, props: [], done: new Set() }; });
  const GATE = from + DAWN * SPEED, TENT = from + PARADE.tent, END = from + PARADE.end;
  const tentAt = (x: number, depth: number) => put(s.add.image(x, GROUND + 4, 'bigtop').setOrigin(0.5, 1).setScale(1.25 / RES).setDepth(depth));
  const glowAt = (x: number, size: number, depth: number) => put(s.add.image(x, GROUND - 90, 'glow').setScale(size / RES).setDepth(depth).setAlpha(0));
  const gateGlow = glowAt(GATE, 8, 50.5), gate = tentAt(GATE, 52).setAlpha(0);
  glowAt(TENT, 7, 3).setAlpha(0.8);
  tentAt(TENT, 30);
  // above the dark, so that their faces can be seen
  const today = put(s.add.image(0, 0, 'now.stand').setOrigin(NOW.tomas / NOW.w, NOW.foot / NOW.h).setDepth(51.5));
  const lamp = put(s.add.image(0, 0, 'lantern').setOrigin(0.5, 0.08).setScale(0.68 / RES).setDepth(51.6)), lampGlow = glowAt(0, 4.6, 51);
  s.hero.setVisible(false);
  s.pal.show(false);
  s.pal.alpha(1);
  const SIZE = 0.8, pair = put(s.add.image(0, 0, 'then').setOrigin(0.5, 130 / 134).setScale(SIZE / RES).setDepth(10).setVisible(false));
  const theirs = put(s.add.image(0, 0, 'home.balloon').setOrigin(0.5, 44 / 50).setScale(0.75 / RES).setDepth(11).setVisible(false)), string = put(s.add.graphics().setDepth(10));

  // One lantern for every fall. Each gets up from the ground when they come past, and goes along with them above their heads.
  const count = Math.min(60, falls), spread = PARADE.stops[8]! - AHEAD - DAWN * SPEED;
  const lights = Array.from({ length: count }, (_, i) => {
    const v = put(s.add.container(0, 0, [s.add.image(0, 0, 'glow').setScale(1 / RES), s.add.image(0, 0, 'lantern').setScale(0.8 / RES)]).setDepth(-1.5).setVisible(false));
    return { v, home: GATE + 120 + ((i + 0.5) / count) * spread, up: 0, x: 30 + ((i * 0.754878 + 0.2) % 1) * 900, y: 34 + ((i * 0.56984) % 1) * 84, size: 0.42 + ((i * 0.618) % 1) * 0.3 };
  });
  // everything Wren ever drew, in order, on a washing line between the names
  const washing = (['build', 'poster', 'hat', 'wheel', 'torn', 'outline', 'new'] as const).map((id, i) => drawingLine(s, put, (stops[i + 1]!.x + stops[i + 2]!.x) / 2, 176, id));
  // the last picture is the first one, drawn again
  const paper = put(s.add.image(0, 0, 'drawing.live').setScale(3.1 / PAPER.res).setDepth(55).setVisible(false)), paperGlow = put(s.add.image(0, 0, 'glow').setScale(11 / RES).setDepth(54).setAlpha(0));
  const thanks = put(s.add.text(0, 0, 'Thank you for playing.', { fontFamily: 'Alegreya, Georgia, serif', fontStyle: 'italic 500', fontSize: '30px', color: '#fff3dc', resolution: RES }).setOrigin(0.5).setDepth(56).setAlpha(0));

  // the three small scenes on the way
  const floor = floorAct(s, put, from, walked, GROUND), glove = gloveAct(s, put, stops[GLOVE]!.x, GROUND);
  const ducks = ducksAct(s, put, stops[DUCKS]!.x, { x: stops[ADMIRAL]!.x, since: () => stops[ADMIRAL]!.since }, GROUND);

  let sign: ReturnType<typeof makersSign> | null = null;
  const once = (q: Live, name: string, when: boolean, run: () => void) => { if (when && !q.done.has(name)) { q.done.add(name); run(); } };
  const image = (q: Live, x: number, top: number, key: string, depth = 4) => { const o = put(s.add.image(x, top, key).setScale(1 / RES).setDepth(depth)); q.props.push(o); return o; };

  function open(q: Live): void {
    q.since = 0;
    const size = q.act === 'title' ? 64 : 46, top = q.act === 'title' ? 190 : 160, plain = q.act === 'plain';
    const parts = [...q.head].map((ch) => put(s.add.text(0, 0, ch, { fontFamily: 'Rye, Georgia, serif', fontSize: `${size}px`, color: '#fff3dc', stroke: '#1f1429', strokeThickness: plain ? 7 : 5, resolution: RES }).setOrigin(0.5).setDepth(6).setAlpha(0)));
    const wide = parts.map((o) => (o.text === ' ' ? size * 0.35 : o.width - (plain ? 7 : 5))), total = wide.reduce((a, b) => a + b, 0);
    let x = q.x - total / 2;
    q.letters = parts.map((o, i) => { const l = { o, x: x + wide[i]! / 2, y: top, vx: 90 + ((i * 53) % 130), spin: i % 2 ? 1 : -1 }; x += wide[i]!; return l; });
    q.board = fairBoard(s, put, { x: q.x, y: top, wide: total, size, sub: q.sub ?? '', plain });
    if (q.act === 'admiral') { q.props.push(put(s.add.rectangle(q.x, GROUND, 5, 60, 0x33213d).setOrigin(0.5, 1).setDepth(0))); image(q, q.x, GROUND - 28, 'drawing.fish', 1).setOrigin(0.5, 1); for (let i = 0; i < 9; i++) q.props.push(put(s.add.rectangle(q.x, -30, 17, 15, 0xc98d4b).setStrokeStyle(3, 0x8a5a2b).setDepth(8.5).setAlpha(0))); }
    if (q.act === 'wheel') {
      q.props.push(put(s.add.image(q.x, GROUND + 6, 'ch1.stand').setOrigin(0.5, 1).setScale(0.86 / RES).setTint(0xd9a0a0).setDepth(-4)));
      image(q, q.x, 156, 'ch1.rim', -3).setTint(0xd9a0a0);
      for (let i = 0; i < 12; i++) image(q, 0, 0, 'ch1.cab', -2.9).setOrigin(0.5, 0.1).setTint(0xffd0b0).setVisible(false);
    }
    if (q.act === 'bell') { image(q, q.x - BELL, GROUND, 'striker', 0).setOrigin(0.5, 1); q.props.push(put(s.add.rectangle(q.x - BELL, GROUND - 22, 14, 9, 0xff5a50).setDepth(1))); }
  }

  function play(q: Live, secs: number, time: number): void {
    const t = (q.since += secs), step = calm ? 0 : 0.055, n = q.letters.length, plain = q.act === 'plain';
    // the name goes down first, on its ropes, and then the ground does the same to him
    let fall = 0;
    if (q.act === 'floor' && !calm) {
      fall = t < 2.1 ? 0 : t < 2.45 ? 620 * (t - 2.1) ** 2 : 76 * (1 - ramp(t, 3.3, 4.6)) + Math.sin((t - 2.45) * 13) * 9 * Math.exp((2.45 - t) * 3);
      once(q, 'drop', t > 2.1, () => { audio.play('drop'); s.fx.crumble(q.x - 130, 200, 260); });
    }
    // the bell goes off when he is beside it, magnet and all
    const RING = (AHEAD - BELL) / PACE, punched = q.act === 'glove' && !calm ? Math.max(0, t - glove.hitAt) : 0;
    const rung = q.act === 'bell' ? Math.max(0, t - RING) : 0, down = plain ? 0 : q.board!.sway(t).y;
    if (punched) fall = -15 * Math.exp(-punched * 3.2) * Math.sin(punched * 15);
    q.letters.forEach((l, i) => {
      const k = clamp((t - (plain ? 0 : 0.3) - i * step) / (plain ? 1.4 : 0.75));
      let { x, y: ly } = l, turn = 0, size = 1;
      if (!calm) {
        if (plain) ly += 14 * (1 - ramp(k, 0, 1));
        else if (q.act === 'ducks' || q.act === 'wheel') size = Math.max(0.01, spring(k));
        else ly -= 330 * (1 - bounce(k));
        ly += down;
        if (q.act === 'music') { ly += Math.sin(time * 2.6 + i * 0.55) * 6; turn = Math.sin(time * 2.6 + i * 0.55 + 1) * 0.1; }
        if (q.act === 'title' && k === 1) ly -= Math.max(0, Math.sin(time * 3 - i * 0.42)) ** 6 * 9;
        if (q.act === 'wheel') turn = Math.max(0, 1 - t / 2.4) ** 2 * 7;
        if (punched) {
          // They come down all over the place and stay there until everything is forgiven, and then they hop back one by one
          const out = clamp(punched / (0.95 + (i % 3) * 0.12)), home = ramp(time - reunited - i * 0.09, 0, 0.55), lies = { x: q.x + 66 + ((i * 7) % n) * 25, y: GROUND - 13 }, turnTo = l.spin * (1.2 + (i % 3) * 0.5);
          const fx = mix(x, lies.x, out), fy = mix(ly, lies.y, out * out) - Math.sin(out * Math.PI) * (90 + (i % 4) * 22) - (out >= 1 ? Math.abs(Math.sin((punched - 1) * 9)) * 16 * Math.exp((1 - punched) * 4.5) : 0);
          x = mix(fx, x, home); ly = mix(fy, ly, home) - Math.sin(home * Math.PI) * 46; turn = mix(turnTo * out + l.spin * Math.sin(out * Math.PI) * 5, 0, home);
        }
        if (rung && rung < 1.2) ly -= Math.abs(Math.sin(clamp((rung - i * 0.03) * 1.6) * Math.PI)) * 30;
      }
      l.o.setPosition(x, ly + fall).setRotation(turn).setScale(size).setAlpha(clamp(k * 4));
    });
    q.board!.update(t, time, fall, 0.9 + n * step, rung);
    if (q.act === 'title') once(q, 'show', t > 0.7, () => { audio.firework(0); s.fx.confetti(q.x, 170, 40); });
    if (q.act === 'admiral') {
      q.props[1]!.setRotation(calm ? 0 : Math.sin(time * 2.2) * 0.08);
      for (let i = 0; i < 9; i++) {
        const k = clamp((t - TOAST - i * 0.1) / 0.9), bit = q.props[i + 2]!;
        bit.setPosition(q.x - 130 + ((i * 97) % 260), -30 + (GROUND - 8 + 30) * (calm ? 1 : bounce(k))).setAngle(i * 40 + (calm ? 0 : k * 200)).setAlpha(clamp(k * 5));
        once(q, `toast${i}`, k > 0.36 && i % 3 === 0, () => audio.play('land'));
      }
    }
    if (q.act === 'wheel') {
      const k = calm ? 1 : spring(clamp(t / 1.3)), turn = calm ? 0 : time * 0.25 - 11 * (1 - ramp(t, 0, 4.5));
      q.props[0]!.setAlpha(clamp(t * 2) * 0.8);
      q.props[1]!.setScale(Math.max(0.01, k) / RES).setAlpha(0.8).setRotation(turn);
      // the cabins that went missing come back, one by one
      for (let i = 0; i < 12; i++) {
        const at = 2.2 + i * 0.36, on = clamp((t - at) * 3), a = turn + (((i * 5) % 12) * Math.PI) / 6, cab = q.props[i + 2]!;
        cab.setVisible(on > 0).setPosition(q.x + Math.cos(a) * WHEEL.r * k, 156 + Math.sin(a) * WHEEL.r * k).setScale(Math.max(0.01, calm ? 1 : spring(on)) / RES).setAlpha(on);
        once(q, `cab${i}`, t > at, () => { audio.chime(i); if (!calm) s.fx.spark(cab.x, cab.y, 5); });
      }
    }
    if (q.act === 'bell') {
      const up = ramp(t, RING - 0.6, RING) * (1 - ramp(t, RING + 0.7, RING + 1.9)), bx = q.x - BELL;
      q.props[1]!.setPosition(bx, GROUND - 22 - up * 232);
      once(q, 'ring', t > RING, () => { audio.play('bell'); audio.firework(0.25, 0.2); s.fx.spark(bx, GROUND - 272, 30); s.fx.ring(bx, GROUND - 272, 0.9, 2.4); s.fx.firework(q.x + 60, 120, 1); });
    }
  }
  const close = (q: Live) => { for (const o of [...q.letters.map((l) => l.o), ...q.props]) o.destroy(); q.board?.destroy(); q.letters = []; q.props = []; q.board = null; q.since = -2; };

  // the two of them as they are today, hand in hand, with Wren's lantern
  function asToday(t: number, x: number, walking: boolean): void {
    const seen = ramp(t, 0.2, 2), breath = walking || calm ? 0 : Math.sin(t * 2) * 0.006;
    today.setTexture(`now.${walking ? `walk${Math.floor(x / 8.6) % WALK_FRAMES}` : 'stand'}`).setPosition(x, y + 1).setScale(TODAY / RES, (TODAY * (1 + breath)) / RES).setAlpha(seen);
    lamp.setPosition(x + (133 - NOW.tomas) * TODAY, y - (NOW.foot - 78) * TODAY).setRotation(calm ? 0 : Math.sin(t * 2.4) * 0.12).setAlpha(seen);
    lampGlow.setPosition(lamp.x - 30, lamp.y + 8).setAlpha(0.8 * seen);
  }
  // Letters of the glove go home when he has the flower
  let reunited = Infinity, last = 0;
  // The two the player knows. On the way three things happen to them, and later they dance: twice round each other, still going forward
  function asPlayed(t: number, x: number, secs: number, cast: Cast | null): void {
    const waltz = stops[WALTZ]!.since, dance = calm || waltz < 0 ? 0 : ramp(waltz, 2.6, 3.3) * (1 - ramp(waltz, 8.2, 8.9)), dancing = dance > 0.5;
    const a = ramp(waltz, 2.6, 8.9) * Math.PI * 4, mid = x - BESIDE / 2, hop = dance * Math.abs(Math.sin(a * 1.5)) * 5, spin = dancing && Math.cos(a) > 0 ? -1 : 1, { hero, pal } = cast ?? {};
    const hx = hero?.x ?? mix(x, mid + Math.cos(a) * 25, dance), px = pal?.x ?? mix(x - BESIDE, mid - Math.cos(a) * 25, dance), going = Math.abs(hx - last) > secs * 20;
    last = hx;
    s.hero.setDepth(dance > 0 && Math.sin(a) < 0 ? 7 : 10);
    s.hero.update({ frame: hero?.frame ?? (dancing ? 'look' : going ? s.hero.runFrame() : 'idle'), x: hx, y: y + (hero?.y ?? -hop), face: hero?.face ?? spin, tilt: hero?.tilt ?? (going ? 0.04 : 0) }, secs, t, calm);
    if (pal) { s.pal.toward(px, y, secs, 26); s.pal.y = y + (pal.y ?? 0); } else s.pal.toward(px, y - hop, secs, dance ? 30 : 12);
    s.pal.update(secs, t, calm, pal?.face ?? (dancing ? -spin : 1), pal?.hand ?? (dancing ? { x: hx + spin * 4, y: y - 26 - hop } : undefined));
    if (glove.given()) { const { cap } = s.hero; wear(cap.x, cap.y, cap.turn - TUCKED.turn * cap.side, s.hero.img.depth); }
  }
  // He keeps the flower. It is tucked in behind the cap, so the stem does not show
  const wear = (fx: number, fy: number, turn: number, depth: number) => glove.flower.setVisible(true).setPosition(fx, fy).setRotation(turn).setDepth(depth - 0.1).setScale(TUCKED.size / RES);
  // Tomas, and the child he was looking for
  function asTheyWere(t: number, x: number, late: number): void {
    const wait = Math.max(0, Math.min(late, 5)), ox = x - 24 - wait * SPEED + Math.max(0, late - 5) * 60, still = late > 0 && late < 5;
    const glee = still && late > 1.6 && late < 4.4 && !calm, hop = glee ? Math.round(Math.abs(Math.sin(t * 9)) * HOPS) : 0;
    const shake = still && late > 2.2 && !calm ? Math.sin(t * 24) * 0.9 : 0, cx = ox + 22;
    pair.setTexture(still ? (hop ? `then.hop${hop}` : 'then') : `then.walk${Math.floor(ox / 7.4) % 10}`).setPosition(cx, y + 1 + shake);
    if (glove.given()) wear(cx + (still ? 26 : 16) * SIZE, y + 1 + shake - (130 - 33) * SIZE, still ? TUCKED.turn : -TUCKED.turn, 10);
    // Wren is behind him, as when they went in, with the balloon in the other hand
    const hx = cx - 46 * SIZE, hy = y + 1 - (50 + hop * 2.5) * SIZE, sway = calm ? 0 : Math.sin(t * 1.3) * 5;
    theirs.setPosition(hx - 5 + sway - (still ? 0 : 5), hy - 36).setAngle(sway);
    string.clear().lineStyle(1.3, 0xfff0d7, 0.9).beginPath().moveTo(theirs.x, theirs.y);
    for (let i = 1; i <= 8; i++) { const k = i / 8; string.lineTo(theirs.x + (hx - theirs.x) * k - Math.sin(k * Math.PI) * 3, theirs.y + (hy - theirs.y) * k); }
    string.strokePath();
  }
  // They float along above the parade, gather round him at his own name, and fill the sky when he has found Wren
  function lanterns(t: number, x: number, secs: number, late: number): void {
    const near = ramp(stops[TOMAS]!.since, 0.4, 4), all = ramp(late, 1.6, 5);
    lights.forEach((l, i) => {
      if (!l.up && x > l.home - 30) { l.up = 0.001; l.v.setVisible(true); if (i % 3 === 0) audio.chime(i); if (!calm) s.fx.spark(l.home, GROUND - 14, 4); }
      if (!l.up) return;
      l.up += secs;
      const k = ramp(l.up, 0, 4.2), a = (i / count) * Math.PI * 2 + (calm ? 0 : t * 0.16), far = i % 3;
      const tx = mix(mix(l.x, x - s.left - 20 + Math.cos(a) * (95 + far * 26), near), l.x, all), ty = mix(mix(l.y, GROUND - s.top - 74 + Math.sin(a) * (66 + far * 18), near), 30 + ((i * 0.56984) % 1) * 310, all);
      l.v.setPosition(s.left + mix(l.home - s.left, tx, k), s.top + mix(GROUND - 16 - s.top, ty, k) + (calm ? 0 : Math.sin(t * 1.3 + i) * 5)).setScale(l.size * (1 + 0.3 * all)).setAlpha(Math.min(1, l.up * 1.5) * 0.9);
    });
  }
  let sketched = 0, scratch = 0;
  // They have gone home, and what stays is the picture from the very beginning
  function lastPicture(t: number, late: number, secs: number): void {
    const out = 1 - ramp(late, 13.1, 14.1), shown = ramp(late, 6, 7.2) * out, lines = clamp((late - 6.8) / 4);
    paper.setVisible(shown > 0).setAlpha(shown).setPosition(s.left + 480, s.top + 222).setRotation(-0.025 + (calm ? 0 : Math.sin(t * 0.7) * 0.006));
    paperGlow.setAlpha(shown * 0.5).setPosition(paper.x, paper.y);
    thanks.setPosition(s.left + 480, s.top + 466).setAlpha(ramp(late, 9.4, 10.6) * out);
    if (late < 5.8 || sketched >= 1) return;
    sketched = calm ? 1 : lines;
    sketch(s, sketched);
    if (!calm && lines > 0 && lines < 0.98 && (scratch -= secs) < 0) { scratch = 0.12 + ((lines * 97) % 1) * 0.12; audio.play('crayon'); }
  }

  let going = -1, rockets = 0, spoke = 0, who: 'today' | 'played' | 'were' = 'today';
  s.film = new Film(900, [{ at: 2.5, run: () => s.host.hint('Take a step') }], (t, secs) => {
    const input = s.script ? { right: true } : s.host.controls.read();
    if (going < 0 && t > 1 && (input.right || t > 20)) { going = t; s.film!.steps = false; s.host.hint(''); audio.setMood('record'); }
    const w = going < 0 ? 0 : t - going, x = from + walked(w), walking = w > 0;

    // Wren to Tomas, and to the player, who did all the looking. Always both lines: the first alone would be a reproach
    if (spoke === 0 && w > SAID) { spoke = 1; s.host.words('You forgot my name.', '', '', true); }
    if (spoke === 1 && w > ANSWER - 1.4) { spoke = 2; s.host.words(); }
    if (spoke === 2 && w > ANSWER) { spoke = 3; s.host.words('You never forgot to look for me,', '', '', true, 'Grandpa.'); }
    if (spoke === 3 && w > NAMED) { spoke = 3.5; s.host.lastWords(true); }
    if (spoke === 3.5 && w > HUSH) { spoke = 4; s.host.words(); }

    const halt = (END - from) / SPEED, late = w - halt;
    const dim = 0.88 * ramp(w, 1.6, SAID - 0.3) * (1 - ramp(w, DAWN - 1.6, DAWN + 0.6));
    s.cover.setAlpha(Math.max(1 - ramp(t, 0, 1.6), dim, ramp(late, 5.6, 8)));
    s.aim(secs, w === 0, { x: Math.min(x, END) + 150, y: 270 });
    s.backdrop.night = 0.62 * ramp(w, 0, 5) * (1 - ramp(w, halt - 26, halt - 4));
    // the way in shines through the dark
    gate.setAlpha(ramp(w, 3, 9)).setDepth(w > DAWN + 0.7 ? 30 : 52);
    gateGlow.setAlpha(0.95 * ramp(w, 3, 9) * (1 - ramp(w, DAWN + 1, DAWN + 5)));

    // they change behind a tent, where nobody can see it
    if (who === 'today' && x > GATE + 10) {
      who = 'played';
      for (const o of [today, lamp, lampGlow]) o.setVisible(false);
      s.hero.settle(x, y); s.hero.setVisible(true);
      s.pal.place(x - BESIDE, y); s.pal.show(true);
      s.fx.confetti(GATE, GROUND - 210, 40);
    }
    if (who === 'played' && x > TENT + 10) { who = 'were'; s.hero.setVisible(false); s.pal.show(false); pair.setVisible(true); theirs.setVisible(true); }
    if (reunited === Infinity && glove.homeAt() && w > glove.homeAt()) reunited = t;
    // all of them, always: one may still be busy while the next has begun
    const asked = who === 'today' ? [] : [floor, ducks, glove].map((act) => act.update(w, x, secs, t));
    if (who === 'today') asToday(t, x, walking); else if (who === 'played') asPlayed(t, x, secs, asked.find((c) => c) ?? null); else asTheyWere(t, x, late);

    if (spoke === 4 && w > PARADE.AGAIN) { spoke = 5; captions.say('end.last'); audio.play('pop'); if (!calm) s.fx.confetti(theirs.x, theirs.y - 20, 18); }
    if (spoke === 5 && late > 9.4) { spoke = 6; s.host.read('Thank you for playing.'); }
    // it lights up exactly when the music comes home
    const made = w - PARADE.MAKER + LIT;
    if (spoke === 6 && made > 0) { spoke = 7; sign = makersSign(s, s.host.maker); s.host.read(`Made with love by ${s.host.maker}`); }
    sign?.(made, ramp(w, PARADE.OVER - 1.6, PARADE.OVER - 0.2), t);
    if (w > PARADE.OVER) { s.film!.skip(); return; }

    for (const q of stops) {
      if (q.since === -1 && x > q.x - AHEAD && w > DAWN - 0.5) open(q);
      if (q.since >= 0) { play(q, secs, t); if (q.x < x - 900) close(q); }
    }
    lanterns(t, x, secs, late);
    for (const turn of washing) turn(x, t);
    lastPicture(t, late, secs);
    if (w > DAWN - 0.8 && w < halt - 20) {
      const every = w < DAWN + 5 ? 0.45 : 2.6;
      if (w - rockets > every) { rockets = w; const i = Math.floor(w * 7), across = 90 + ((i * 211) % 800); s.fx.firework(s.left + across, 60 + ((i * 67) % 120), i); if (w > DAWN + 5 || i % 2) audio.firework(w < DAWN + 5 ? 0.1 + ((i * 37) % 40) / 100 : 0.8, across / 480 - 1); }
    }
    s.draw(1, secs, true);
    const were = who === 'were', bx = x + 270, home = ramp(x, TENT - 330, TENT - 60), by = y - 112 + (calm ? 0 : Math.sin(t * 1.6) * 7);
    s.balloon.setVisible(!were).setPosition(bx + (TENT - bx) * home, by).setScale(1 / RES).setAlpha(1);
    s.glow.setVisible(true).setPosition(were ? theirs.x : s.balloon.x, were ? theirs.y - 18 : by).setAlpha(0.8);
  }, () => {
    s.film = null;
    s.backdrop.wrap = false;
    s.hero.setDepth(10);
    s.host.words(); s.host.hint(''); s.host.read('');
    captions.clear();
    finished();
  });
  s.film.locked = true;
  s.film.steps = true;
}
