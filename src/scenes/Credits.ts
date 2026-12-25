import type Phaser from 'phaser';
import { CREDITS_MUSIC } from '../audio/score.ts';
import { HOPS, RES } from '../art/textures.ts';
import { build, TILE } from '../core/room.ts';
import type { RoomDef } from '../core/types.ts';
import { BESIDE } from './Companion.ts';
import { Film, ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

const SPEED = 84, GROUND = 14 * TILE, TILES = 420;
const PATH: RoomDef = { id: 'again-tomorrow', chapter: 1, map: build(TILES, 18, [[4, 13, 1, 'P'], [0, 14, TILES, '#', 4], [TILES - 1, 0, 1, 'B']]), traps: [] };
/** Seconds after the first step at which the sentence is shown and the parade begins. */
const SAID = 4, ANSWER = 9.5, DAWN = 18;

type Act = 'title' | 'floor' | 'ducks' | 'admiral' | 'glove' | 'bell' | 'wheel' | 'music' | 'plain';
/** `size` is how many play along: see `parade` in score.ts. */
interface Stop { act: Act; head: string; sub?: string; room?: number; size?: number }
/** Roadside attractions, in the order they are passed. The jokes stop before the last two. */
const STOPS: Stop[] = [
  { act: 'title', head: 'Gets You Every Time', room: 760 },
  { act: 'floor', head: 'The Floor', sub: 'did its best', size: 2 },
  { act: 'ducks', head: 'The Ducks', sub: 'two of them can say quack', size: 3 },
  { act: 'admiral', head: 'The Admiral', sub: 'worked for toast' },
  { act: 'glove', head: 'The Glove', sub: 'would like to say sorry', size: 4 },
  { act: 'bell', head: 'The Bell', sub: 'there was a magnet in his shoe' },
  { act: 'wheel', head: 'The Big Wheel', sub: 'also known as the moon' },
  CREDITS_MUSIC === 'waltz' ? { act: 'music', head: 'The Waltz', sub: 'Mum still sings it. Badly.' }
  // The licence asks for this wording, and for saying that it was changed. Do not shorten it.
  : { act: 'music', head: '"Home Was You"', sub: 'by Scott Buckley, released under CC-BY 4.0\nwww.scottbuckley.com.au\n(shortened for this walk)', room: 720 },
  { act: 'plain', head: 'And you', sub: 'If you have a Tomas of your own, you are not alone.\nA dementia charity near you can help.', room: 720, size: 2 },
  { act: 'plain', head: 'Tomas', sub: 'who never stopped looking', size: 1 },
  { act: 'plain', head: 'Wren', sub: 'who kept coming back', size: 1 },
];

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const bounce = (k: number) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) { k -= 1.5 / d; return n * k * k + 0.75; } if (k < 2.5 / d) { k -= 2.25 / d; return n * k * k + 0.9375; } k -= 2.625 / d; return n * k * k + 0.984375; };
const spring = (k: number) => (k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

interface Letter { o: Phaser.GameObjects.Text; x: number; y: number; vx: number; spin: number }
interface Live extends Stop { x: number; since: number; letters: Letter[]; sub_: Phaser.GameObjects.Text | null; props: (Phaser.GameObjects.Image | Phaser.GameObjects.Container | Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle)[]; done: Set<string> }

/** SPOILERS. The player takes one last step, and everything they met on the way comes out to wave. */
export function credits(s: RoomScene, finished: () => void): void {
  const { audio, captions } = s.host, calm = s.calm;
  s.load_(PATH, 0);
  s.staged = true;
  s.mode = 'film';
  s.backdrop.wrap = true;
  s.pal.show(true);
  s.pal.alpha(1);
  audio.setMood('clock');
  const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { s.world.push(o); return o; };
  const from = s.startX(PATH), y = GROUND;
  s.pal.place(from - BESIDE, y);

  let px = from + DAWN * SPEED + 420;
  const stops: Live[] = STOPS.map((stop) => { const x = px + (stop.room ?? 600) / 2; px += stop.room ?? 600; return { ...stop, x, since: -1, letters: [], sub_: null, props: [], done: new Set() }; });
  // Behind this tent they become who they really are.
  const TENT = px + 330, END = TENT + 520;
  put(s.add.image(TENT, GROUND + 4, 'ch1.tent.near').setOrigin(0.5, 1).setScale(1.25 / RES).setDepth(30));
  // They face each other in the drawing, with him on the right, so here it is turned round.
  const SIZE = 0.8, pair = put(s.add.image(0, 0, 'pair').setOrigin(0.5, 130 / 134).setScale(-SIZE / RES, SIZE / RES).setDepth(10).setVisible(false));
  const theirs = put(s.add.image(0, 0, 'home.balloon').setOrigin(0.5, 44 / 50).setScale(0.75 / RES).setDepth(11).setVisible(false)), string = put(s.add.graphics().setDepth(10));

  const once = (q: Live, name: string, when: boolean, run: () => void) => { if (when && !q.done.has(name)) { q.done.add(name); run(); } };
  const image = (q: Live, x: number, top: number, key: string, depth = 4) => { const o = put(s.add.image(x, top, key).setScale(1 / RES).setDepth(depth)); q.props.push(o); return o; };

  function open(q: Live): void {
    q.since = 0;
    if (q.size !== undefined) audio.party = q.size; else if (q.act === 'title') audio.party = 1;
    const size = q.act === 'title' ? 74 : 46, top = q.act === 'title' ? 190 : 168;
    const parts = [...q.head].map((ch) => put(s.add.text(0, 0, ch, { fontFamily: 'Rye, Georgia, serif', fontSize: `${size}px`, color: '#fff3dc', stroke: '#1f1429', strokeThickness: 7, resolution: RES }).setOrigin(0.5).setDepth(6).setAlpha(0)));
    const wide = parts.map((o) => (o.text === ' ' ? size * 0.35 : o.width - 7)), total = wide.reduce((a, b) => a + b, 0);
    let x = q.x - total / 2;
    q.letters = parts.map((o, i) => { const l = { o, x: x + wide[i]! / 2, y: top, vx: 90 + ((i * 53) % 130), spin: i % 2 ? 1 : -1 }; x += wide[i]!; return l; });
    if (q.sub) q.sub_ = put(s.add.text(q.x, top + 34, q.sub, { fontFamily: 'Alegreya, Georgia, serif', fontStyle: 'italic', fontSize: '24px', color: '#fff3dc', stroke: '#1f1429', strokeThickness: 5, align: 'center', lineSpacing: 1, resolution: RES }).setOrigin(0.5, 0).setDepth(6).setAlpha(0));
    if (q.act === 'floor') { const slab = put(s.add.container(q.x, 262).setDepth(0.5)); for (let i = 0; i < 9; i++) slab.add(s.add.image((i - 4.5) * TILE, 0, `ch1.top${i % 2}`).setOrigin(0).setScale(1 / RES)); q.props.push(slab); }
    if (q.act === 'ducks') for (const [i, say] of ['Quack.', 'Quack.', 'Moo.'].entries()) {
      image(q, 0, 0, 'duck').setOrigin(0.5, 1);
      q.props.push(put(s.add.text(0, 0, say, { fontFamily: 'Gochi Hand, cursive', fontSize: i === 2 ? '30px' : '23px', color: '#33213d', backgroundColor: '#fff3dc', padding: { x: 8, y: 2 }, resolution: RES }).setOrigin(0.5, 1).setDepth(7).setScale(0)));
    }
    if (q.act === 'admiral') { q.props.push(put(s.add.rectangle(q.x, GROUND, 5, 60, 0x33213d).setOrigin(0.5, 1).setDepth(0))); image(q, q.x, GROUND - 40, 'drawing.fish', 1).setOrigin(0.5, 1); for (let i = 0; i < 9; i++) q.props.push(put(s.add.rectangle(q.x, -30, 17, 15, 0xc98d4b).setStrokeStyle(3, 0x8a5a2b).setDepth(5).setAlpha(0))); }
    if (q.act === 'wheel') { q.props.push(put(s.add.image(q.x, GROUND + 6, 'ch1.stand').setOrigin(0.5, 1).setScale(0.86 / RES).setTint(0xd9a0a0).setDepth(-4))); image(q, q.x, 156, 'ch1.rim', -3).setTint(0xd9a0a0); }
    if (q.act === 'glove') image(q, q.x - 900, 168, 'glove', 8).setFlipX(true);
    if (q.act === 'bell') { image(q, q.x + 215, GROUND, 'striker', 0).setOrigin(0.5, 1); q.props.push(put(s.add.rectangle(q.x + 215, GROUND - 22, 14, 9, 0xff5a50).setDepth(1))); }
  }

  function play(q: Live, secs: number, time: number): void {
    const t = (q.since += secs), step = calm ? 0 : 0.055, n = q.letters.length;
    let fall = 0;
    if (q.act === 'floor' && !calm) {
      // It holds. It holds. It does not hold. It comes back up as if nothing happened.
      fall = t < 2.1 ? 0 : t < 3.6 ? Math.min(420, 900 * (t - 2.1) ** 2) : 420 * (1 - ramp(t, 3.6, 5));
      once(q, 'drop', t > 2.1, () => { audio.play('drop'); s.fx.crumble(q.x - 130, 262, 260); });
    }
    const hit = 2.2, punched = q.act === 'glove' && !calm ? Math.max(0, t - hit) : 0;
    const rung = q.act === 'bell' && !calm ? Math.max(0, t - 2.3) : 0;
    q.letters.forEach((l, i) => {
      const k = clamp((t - i * step) / (q.act === 'plain' ? 1.4 : 0.85));
      let { x, y: ly } = l, turn = 0, size = 1;
      if (!calm) {
        if (q.act === 'plain') ly += 14 * (1 - ramp(k, 0, 1));
        else if (q.act === 'ducks' || q.act === 'wheel') size = Math.max(0.01, spring(k));
        else ly -= 330 * (1 - bounce(k));
        if (q.act === 'music') { ly += Math.sin(time * 2.6 + i * 0.55) * 9; turn = Math.sin(time * 2.6 + i * 0.55 + 1) * 0.1; }
        if (q.act === 'title' && k === 1) ly -= Math.max(0, Math.sin(time * 3 - i * 0.42)) ** 6 * 16;
        if (q.act === 'wheel') { const a = Math.max(0, 1 - t / 2.4) ** 2 * 7; turn = a; }
        if (punched) {
          // Knocked flying, and then, a little embarrassed, back into line.
          const out = Math.min(punched, 1.1), home = ramp(punched, 1.7, 2.9);
          x += l.vx * out * 1.9 * (1 - home); ly += (-190 * out + 300 * out * out + ((i * 37) % 60) * out) * (1 - home); turn = l.spin * out * 6.5 * (1 - home);
        }
        if (rung && rung < 1.2) ly -= Math.abs(Math.sin(clamp((rung - i * 0.03) * 1.6) * Math.PI)) * 38;
      }
      l.o.setPosition(x, ly + fall).setRotation(turn).setScale(size).setAlpha(clamp(k * 4));
    });
    q.sub_?.setAlpha(ramp(t, 0.9 + n * step, 1.9 + n * step)).setY(q.act === 'title' ? 236 : q.act === 'floor' ? 294 : 202);
    if (q.act === 'title') once(q, 'show', t > 0.7, () => { audio.play('burst'); s.fx.confetti(q.x, 170, 40); });
    if (q.act === 'floor') q.props[0]!.setPosition(q.x, 214 + 8 + fall).setAlpha(clamp(t * 3));
    if (q.act === 'ducks') for (let i = 0; i < 3; i++) {
      const duck = q.props[i * 2]!, words = q.props[i * 2 + 1]!, x = q.x + 520 - t * 95 + i * 128, hop = calm ? 0 : Math.abs(Math.sin(t * 4.4 + i * 0.9)) * 13;
      duck.setPosition(x, GROUND + 22 - hop).setRotation(calm ? 0 : Math.sin(t * 4.4 + i * 0.9) * 0.09);
      (duck as Phaser.GameObjects.Image).setFlipX(true);
      const at = 2.4 + i * 1.15;
      words.setPosition(x - 26, GROUND - 56 - hop).setScale(Math.max(0, spring(clamp((t - at) * 4)))).setAlpha(t > at ? 1 : 0);
      once(q, `say${i}`, t > at, () => audio.play('quack'));
    }
    if (q.act === 'admiral') {
      q.props[1]!.setRotation(calm ? 0 : Math.sin(time * 2.2) * 0.07);
      // Payday.
      for (let i = 0; i < 9; i++) {
        const k = clamp((t - 1.8 - i * 0.16) / 1.1), bit = q.props[i + 2]!;
        bit.setPosition(q.x - 130 + ((i * 97) % 260), -30 + (GROUND - 8 + 30) * (calm ? 1 : bounce(k))).setAngle(i * 40 + (calm ? 0 : k * 200)).setAlpha(clamp(k * 5));
        once(q, `toast${i}`, k > 0.36 && i % 3 === 0, () => audio.play('land'));
      }
    }
    if (q.act === 'wheel') {
      const k = calm ? 1 : spring(clamp(t / 1.3));
      q.props[0]!.setAlpha(clamp(t * 2) * 0.8);
      // It arrives far too fast, and settles down.
      q.props[1]!.setScale(Math.max(0.01, k) / RES).setAlpha(0.8).setRotation(calm ? 0 : time * 0.25 - 11 * (1 - ramp(t, 0, 4.5)));
    }
    if (q.act === 'glove') {
      const reach = ramp(t, hit - 0.35, hit) * (1 - ramp(t, hit + 0.5, hit + 1.6));
      q.props[0]!.setPosition(q.x - 620 + reach * 520, 168).setScale((calm ? 0 : 2.4) / RES);
      once(q, 'hit', !calm && t > hit, () => { audio.play('shove'); s.fx.confetti(q.x - 60, 168, 26); s.fx.ring(q.x - 90, 168, 1, 2.4); });
    }
    if (q.act === 'bell') {
      const up = ramp(t, 1.75, 2.3) * (1 - ramp(t, 3, 4.2));
      q.props[1]!.setPosition(q.x + 215, GROUND - 22 - up * 232);
      once(q, 'ring', t > 2.3, () => { audio.play('burst'); s.fx.spark(q.x + 215, GROUND - 272, 30); s.fx.ring(q.x + 215, GROUND - 272, 0.9, 2.4); s.fx.firework(q.x + 60, 120, 1); });
    }
  }
  const close = (q: Live) => { for (const o of [...q.letters.map((l) => l.o), ...q.props, ...(q.sub_ ? [q.sub_] : [])]) o.destroy(); q.letters = []; q.props = []; q.sub_ = null; q.since = -2; };

  let going = -1, rockets = 0, spoke = 0, ended = -1, gone = false;
  s.film = new Film(900, [{ at: 2.5, run: () => s.host.hint('Take a step') }], (t, secs) => {
    const input = s.script ? { right: true } : s.host.controls.read();
    if (going < 0 && t > 1 && (input.right || t > 20)) { going = t; s.film!.steps = false; s.host.hint(''); audio.party = 0; audio.creditsMusic(); }
    const w = going < 0 ? 0 : t - going, x = from + w * SPEED, walking = w > 0;

    // One sentence, with a breath in the middle.
    if (spoke === 0 && w > SAID) { spoke = 1; s.host.words('He forgot my name.', '', '', true); }
    if (spoke === 1 && w > ANSWER - 1.5) { spoke = 2; s.host.words(); }
    if (spoke === 2 && w > ANSWER) { spoke = 3; s.host.words('He never forgot to look for me.', '', '', true); }
    if (spoke === 3 && w > DAWN - 2) { spoke = 4; s.host.words(); }

    const stopAt = END, halt = (stopAt - from) / SPEED, late = w - halt;
    if (late > 0 && ended < 0) ended = t;
    const dim = 0.88 * ramp(w, 1.6, SAID - 0.3) * (1 - ramp(w, DAWN - 1.6, DAWN + 0.6));
    s.cover.setAlpha(Math.max(1 - ramp(t, 0, 1.6), dim, ramp(late, 9, 11.5)));
    const inside = x > TENT + 10;
    // The camera stops, and lets them go on without us.
    s.aim(secs, w === 0, { x: Math.min(x, stopAt) + 150, y: 270 });
    s.backdrop.night = 0.62 * ramp(w, 0, 5) * (1 - ramp(w, halt - 26, halt - 4));

    if (!inside) {
      s.hero.update({ frame: walking ? s.hero.runFrame() : 'idle', x, y, face: 1, tilt: walking ? 0.04 : 0 }, secs, t, calm);
      s.pal.toward(x - BESIDE, y, secs, 8);
      s.pal.update(secs, t, calm, 1);
    } else {
      if (!gone) { gone = true; s.hero.setVisible(false); s.pal.show(false); pair.setVisible(true); theirs.setVisible(true); }
      // They wait a moment at the end of the path. Then, of course, they go round again.
      const wait = Math.max(0, Math.min(late, 5)), ox = x - 24 - wait * SPEED + Math.max(0, late - 5) * 60, still = late > 0 && late < 5;
      const glee = still && late > 1.6 && late < 4.4 && !calm, hop = glee ? Math.round(Math.abs(Math.sin(t * 9)) * HOPS) : 0;
      const shake = still && late > 2.2 && !calm ? Math.sin(t * 24) * 0.9 : 0, cx = ox + 22;
      pair.setTexture(still ? (hop ? `pair.hop${hop}` : 'pair') : `pair.walk${Math.floor(ox / 7.4) % 10}`).setPosition(cx, y + 1 + shake);
      // One string, from the child's hand to the knot.
      const hx = cx + 46 * SIZE, hy = y + 1 - (50 + hop * 2.5) * SIZE, sway = calm ? 0 : Math.sin(t * 1.3) * 5;
      theirs.setPosition(hx + 5 + sway - (still ? 0 : 5), hy - 36).setAngle(sway);
      string.clear().lineStyle(1.3, 0xfff0d7, 0.9).beginPath().moveTo(theirs.x, theirs.y);
      for (let i = 1; i <= 8; i++) { const k = i / 8; string.lineTo(theirs.x + (hx - theirs.x) * k - Math.sin(k * Math.PI) * 3, theirs.y + (hy - theirs.y) * k); }
      string.strokePath();
    }
    if (spoke === 4 && late > 1.6) { spoke = 5; captions.say('end.last'); audio.play('pop'); audio.party = 4; if (!calm) s.fx.confetti(theirs.x, theirs.y - 20, 18); }
    if (spoke === 5 && late > 11.8) { spoke = 6; s.host.words('Thank you for playing.'); }
    if (spoke === 6 && late > 15.8) { spoke = 7; s.host.words(); }
    if (spoke === 7 && late > 17.2) { spoke = 8; s.host.words('Made with love by', s.host.maker); }
    if (spoke === 8 && late > 22) { spoke = 9; s.host.words(); }
    if (late > 23.5) { s.film!.skip(); return; }

    for (const q of stops) {
      if (q.since === -1 && x > q.x - 470 && w > DAWN - 0.5) open(q);
      if (q.since >= 0) { play(q, secs, t); if (q.x < x - 900) close(q); }
    }
    // Fireworks: a great many at first, and then only now and then.
    if (w > DAWN - 0.8 && w < halt - 20) {
      const every = w < DAWN + 5 ? 0.45 : 2.6;
      if (w - rockets > every) { rockets = w; const i = Math.floor(w * 7); s.fx.firework(s.left + 90 + ((i * 211) % 800), 60 + ((i * 67) % 120), i); if (w < DAWN + 5 && i % 2) audio.play('burst'); }
    }
    s.draw(1, secs, true);
    // It stays just ahead of them, until he finds who it belongs to.
    const bx = x + 270, near = ramp(x, TENT - 330, TENT - 60), by = y - 112 + (calm ? 0 : Math.sin(t * 1.6) * 7);
    s.balloon.setVisible(!inside).setPosition(bx + (TENT - bx) * near, by).setScale(1 / RES).setAlpha(1);
    s.glow.setVisible(true).setPosition(inside ? theirs.x : s.balloon.x, inside ? theirs.y - 18 : by).setAlpha(0.8);
  }, () => {
    s.film = null;
    s.backdrop.wrap = false;
    s.host.words(); s.host.hint('');
    captions.clear();
    finished();
  });
  s.film.locked = true;
  s.film.steps = true;
}
