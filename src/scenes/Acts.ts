import type Phaser from 'phaser';
import { arrives, staysFor } from '../content/cues.ts';
import { RES } from '../art/textures.ts';
import { TILE } from '../core/room.ts';
import { BESIDE } from './Companion.ts';
import { ramp } from './Film.ts';
import type { RoomScene } from './RoomScene.ts';

// Three small scenes in the credits: the floor, the ducks and the glove. The two of them stop for each, see STAYS in cues.ts.
type Put = <T extends Phaser.GameObjects.GameObject>(o: T) => T;
type Img = Phaser.GameObjects.Image;
export interface Hand { x: number; y: number; thrown?: number; pull?: number }
// what the two of them do. Whatever is left out, they do as always
export interface Cast { hero?: { x: number; y?: number; frame?: string; face?: 1 | -1; tilt?: number }; pal?: { x: number; y?: number; face?: 1 | -1; hand?: Hand } }
export interface Act { update: (w: number, x: number, secs: number, time: number) => Cast | null }

// the flower in his cap: how big, and how far it leans back
export const TUCKED = { size: 0.46, turn: 0.5 };
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const pop = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);
const between = (t: number, a: number, b: number) => t >= a && t < b;
// things that happen once
const events = () => { const done = new Set<string>(); return (name: string, when: boolean, run: () => void) => { if (when && !done.has(name)) { done.add(name); run(); } }; };

// "!" and the like, written the way Wren writes
function remarks(s: RoomScene, put: Put) {
  const all = new Map<string, Phaser.GameObjects.Text>();
  return (name: string, text: string, t: number, long: number, x: number, y: number, size = 30): void => {
    let o = all.get(name);
    if (t < 0 || t > long) { o?.setVisible(false); return; }
    if (!o) all.set(name, (o = put(s.add.text(0, 0, text, { fontFamily: 'Gochi Hand, cursive', fontSize: `${size}px`, color: '#33213d', backgroundColor: '#fff3dc', padding: { x: 9, y: 2 }, resolution: RES }).setOrigin(0.5, 1).setDepth(12))));
    o.setVisible(true).setPosition(x, y - (s.calm ? 0 : Math.abs(Math.sin(t * 5)) * 3 * Math.exp(-t))).setScale(s.calm ? 1 : Math.max(0.01, pop(t * 5))).setAlpha(1 - ramp(t, long - 0.25, long));
  };
}

// He steps on a trapdoor. It creaks, he looks at Wren, it opens, and for a moment he does not notice that he is standing on nothing.
export function floorAct(s: RoomScene, put: Put, from: number, walk: (w: number) => number, ground: number): Act {
  const { audio } = s.host, calm = s.calm, once = events(), say = remarks(s, put), start = arrives('floor'), stay = staysFor('floor');
  const hole = Math.floor((from + walk(start + 1) - 45) / TILE) * TILE, wide = 3 * TILE, middle = hole + 47, over = hole + wide + 32, edge = hole - 17;
  // the pit, with everything that has gone down there before
  const pit = put(s.add.graphics().setDepth(1.3).setVisible(false));
  for (let i = 0; i < 12; i++) pit.fillStyle([0x1d1129, 0x1b1027, 0x190f25, 0x170d22, 0x150c20, 0x130b1d][Math.min(5, i >> 1)]!).fillRect(hole, ground + i * 11, wide, 11.5);
  for (const [x, w] of [[hole, 7], [hole + wide - 7, 7]] as const) { pit.fillStyle(0x4a2f3a).fillRect(x, ground, w, 140); for (let i = 0; i < 5; i++) pit.fillStyle(0x33213d).fillRect(x, ground + 20 + i * 26, w, 2); }
  const lost = ([['home.sock', 20, 0.62, -0.5], ['home.kettle', 47, 0.55, 0.3], ['home.slippers', 70, 0.6, -0.15]] as const).map(([key, x, size, turn]) => put(s.add.image(hole + x, ground + 124, key).setOrigin(0.5, 1).setScale(size / RES).setRotation(turn).setDepth(1.35).setTint(0x9a86a8).setVisible(false)));
  // two doors with the same pattern as the floor, so nobody can tell
  const key = (i: number) => `ch1.top${Math.abs((hole / TILE + i) % 2)}`, part = (i: number, x: number, a: number, b: number) => s.add.image(x, 0, key(i)).setOrigin(0).setScale(1 / RES).setCrop(a * RES, 0, b * RES, 15 * RES);
  const plank = (x: number) => s.add.rectangle(x, 12, 45, 6, 0x6b4a3a).setOrigin(0);
  const left = put(s.add.container(hole, ground, [plank(0), part(0, 0, 0, 30), part(1, 30, 0, 15)]).setDepth(1.5).setVisible(false));
  const right = put(s.add.container(hole + wide, ground, [plank(-45), part(2, -30, 0, 30), part(1, -60, 15, 15)]).setDepth(1.5).setVisible(false));
  const OPEN = 0.75, FALL = 1.2, CATCH = 1.56, HAUL = 2.35, FLY = 2.95, LAND = 3.62, SHUT = 3.78, LAUGH = 4.15, DEEP = 82;
  const doors = (T: number): number => {
    if (calm) return 1.5 * ramp(T, 0.9, 1.9) * (1 - ramp(T, 2.9, 3.9));
    const burp = between(T, stay + 1.5, stay + 2.1) ? Math.abs(Math.sin(((T - stay - 1.5) / 0.3) * Math.PI)) * 0.3 * (1 - (T - stay - 1.5) / 0.6) : 0;
    if (T < OPEN) return burp;
    const u = T - OPEN, down = 1.5 * (1 - Math.exp(-7 * u) * Math.cos(12 * u));
    if (T < SHUT - 0.16) return down;
    const v = T - SHUT;
    return burp + (v < 0 ? 1.5 * (-v / 0.16) : 0.22 * Math.abs(Math.sin(v * 13)) * Math.exp(-v * 6));
  };
  return { update(w, x) {
    const T = w - start, a = doors(T), shiver = !calm && between(T, 0.12, OPEN) ? Math.sin(T * 70) * 0.02 : 0;
    const seen = a > 0.012 || shiver !== 0;
    // shut, it is only a floor: the pit is not there until the doors let you see it
    const depth = ramp(a, 0.06, 0.4), sink = shiver ? 2 : 0;
    for (const o of [left, right]) o.setVisible(seen).setY(ground + sink);
    for (const o of [pit, ...lost]) o.setVisible(depth > 0).setAlpha(depth);
    left.setRotation(a + shiver).setX(hole + 18 * Math.sin(a)); right.setRotation(-a + shiver).setX(hole + wide - 18 * Math.sin(a));
    if (T < -1.2 || T > stay + 6) return null;
    once('creak', T > 0.1, () => { audio.play('slide'); s.fx.crumble(hole, ground, wide); });
    if (calm) {
      // he sees it in time
      const wait = hole - 14, hx = T < 4 ? Math.min(x, wait) : mix(wait, x, ramp(T, 4, 5.6));
      return { hero: { x: hx, frame: T < 0 || T > 4 ? undefined : T < 2.6 ? 'look' : 'chuckle0' }, pal: { x: hx - BESIDE } };
    }
    once('open', T > OPEN, () => { audio.play('drop'); s.quake(180, 0.006); s.fx.crumble(hole, ground, wide); s.fx.chips(middle, ground + 4, 10); });
    once('caught', T > CATCH, () => { audio.play('caught'); s.host.buzz('caught'); s.hero.kick(-1.3); s.fx.chips(hole, ground + 3, 5); });
    once('heave', T > HAUL, () => s.host.audio.play('slide'));
    once('fly', T > FLY, () => { audio.play('spring'); s.hero.kick(-1); });
    once('land', T > LAND, () => { audio.play('land'); s.hero.kick(1.1); s.fx.land(over, ground, 0.6); });
    once('shut', T > SHUT, () => { audio.play('crash'); s.quake(150, 0.005); s.hero.kick(-0.7); s.fx.crumble(hole, ground, wide); s.fx.ring(middle, ground, 1, 0.4); });
    once('burp', T > stay + 1.6, () => { audio.play('land'); s.fx.crumble(hole + 30, ground, 30); });

    const hero: NonNullable<Cast['hero']> = { x: mix(x, middle, ramp(T, -0.9, 0)) }, pal: NonNullable<Cast['pal']> = { x: Math.min(x - BESIDE, edge) };
    const u = clamp((T - FALL) / (CATCH - FALL)), hang = T - CATCH;
    if (T >= 0 && T < OPEN) Object.assign(hero, { x: middle, y: 2, frame: T < 0.3 ? 'crouch' : 'look', face: T > 0.42 ? -1 : 1 });
    // running on the spot, on nothing
    else if (between(T, OPEN, FALL)) Object.assign(hero, { x: middle, y: -5 - Math.sin(((T - OPEN) / (FALL - OPEN)) * Math.PI) * 5, frame: T < OPEN + 0.12 ? 'look' : `run${Math.floor(T * 34) % 12}`, face: T < OPEN + 0.12 ? -1 : 1 });
    else if (between(T, FALL, CATCH)) Object.assign(hero, { x: middle, y: -5 + (DEEP + 5) * u * u, frame: 'fall', tilt: 0.1 });
    else if (between(T, CATCH, FLY)) {
      // one good pull, a bit of a slip, and then all at once
      const deep = DEEP + 17 * Math.exp(-3.4 * hang) * Math.sin(15 * hang) - 30 * ramp(T, HAUL, HAUL + 0.28) + 15 * ramp(T, HAUL + 0.32, HAUL + 0.42) + 6 * ramp(T, FLY - 0.16, FLY);
      const swing = Math.exp(-0.9 * hang) * Math.sin(hang * 6.2);
      Object.assign(hero, { x: middle + swing * 13, y: deep, frame: `hang${Math.floor(hang * 5) % 2}`, tilt: -swing * 0.34, face: 1 });
    } else if (between(T, FLY, LAND)) {
      const k = (T - FLY) / (LAND - FLY);
      Object.assign(hero, { x: mix(middle, over, k), y: mix(73, 0, k) - 84 * Math.sin(k * Math.PI), frame: k < 0.55 ? 'jump' : 'fall', tilt: Math.sin(k * Math.PI) * 0.4, face: 1 });
    } else if (T >= LAND && T < stay + 6) {
      const shock = between(T, SHUT, SHUT + 0.26) ? Math.sin(((T - SHUT) / 0.26) * Math.PI) * 15 : 0, off = Math.max(over, x);
      Object.assign(hero, { x: off, y: -shock });
      if (T < LAUGH) Object.assign(hero, { frame: T < LAND + 0.14 ? 'crouch' : shock ? 'jump' : 'look', face: T > LAND + 0.2 ? -1 : 1 });
      else if (T < stay + 0.1) Object.assign(hero, { frame: T < stay - 0.35 ? `laugh${Math.floor(T * 7.4) % 2}` : 'chuckle0', face: -1 });
      else if (x < over) hero.frame = 'idle';
    }
    // Wren sees it coming a moment too late, throws the scarf, and is nearly pulled in as well
    if (T >= -0.5 && T < SHUT + 0.5) pal.x = Math.min(x - BESIDE, edge) + (T > CATCH ? 11 * ramp(T, CATCH, CATCH + 0.12) - 19 * ramp(T, HAUL, FLY) + 8 * ramp(T, LAND, LAND + 0.3) : 0);
    if (between(T, OPEN + 0.1, FLY + 0.3)) pal.hand = { x: hero.x - 1, y: ground + (hero.y ?? 0) - 21, thrown: ramp(T, FALL - 0.1, CATCH - 0.04), pull: 0.35 * ramp(T, CATCH - 0.05, CATCH + 0.1) + 0.65 * ramp(T, HAUL, HAUL + 0.3) };
    if (T >= SHUT + 0.5) {
      // over the doors in one long step, just to be sure
      const k = clamp((T - SHUT - 0.5) / 0.75), to = Math.max(over, x) - BESIDE;
      pal.x = mix(edge, k < 1 ? over - BESIDE + 4 : to, k); pal.y = -Math.sin(k * Math.PI) * 30;
      once('hop', k > 0, () => audio.play('jump')); once('hopped', k >= 1, () => { audio.play('land'); s.fx.step(pal.x, ground); });
    }
    say('oh', '!', T - 0.42, OPEN + 0.4 - 0.42, middle, ground - 58, 34);
    return { hero, pal };
  } };
}

// one duck: a body, a head on a neck, a wing and two feet
class Duck {
  readonly box: Phaser.GameObjects.Container;
  private body: Img; private head: Img; private wing: Img; private feet: Img[]; private stick: Phaser.GameObjects.Graphics;
  x = 0; face = 1; away = -1; walked = 0;
  private turn = 1; private cow: boolean; private size: number; private s: RoomScene;
  constructor(s: RoomScene, put: Put, x: number, size: number, cow: boolean) {
    this.s = s; this.cow = cow; this.size = size; this.x = x;
    const image = (key: string, ix: number, iy: number, ox: number, oy: number) => s.add.image(ix, iy, key).setOrigin(ox, oy).setScale(1 / RES);
    this.stick = put(s.add.graphics().setDepth(7.3));
    this.feet = [image('quack.foot', -7, -15, 0.38, 0.05).setTint(0xd0c0b0), image('quack.foot', 6, -15, 0.38, 0.05)];
    this.body = image(cow ? 'quack.cow' : 'quack.body', 0, -12, 0.5, 1); this.head = image(cow ? 'quack.moo' : 'quack.head', 20, -30, 0.4, 0.86); this.wing = image(cow ? 'quack.cowwing' : 'quack.wing', 10, -36, 0.92, 0.25);
    this.box = put(s.add.container(x, 0, [this.feet[0]!, this.body, this.feet[1]!, this.head, this.wing]).setDepth(7.5));
  }
  // walk: how fast its feet go, or 0. nod: the head, down is more. up: how far off the ground
  pose(ground: number, p: { up?: number; walk?: number; nod?: number; open?: boolean; flap?: number; squash?: number; turn?: number; stick?: number; wave?: number }, secs: number): void {
    const { up = 0, walk = 0, nod = 0, open = false, flap = 0, squash = 0, turn = 0, stick = 0, wave = 0 } = p, z = this.size;
    this.walked += walk * secs;
    this.turn += (this.face - this.turn) * Math.min(1, secs * 14);
    const flat = Math.abs(this.turn) < 0.2 ? 0.2 * this.face : this.turn, step = Math.sin(this.walked), waddle = walk ? step * 0.13 : 0;
    this.box.setPosition(this.x, ground - up - (walk && !this.s.calm ? Math.abs(Math.cos(this.walked)) * 3 : 0)).setScale(flat * z * (1 + squash * 0.7), z * (1 - squash)).setRotation(turn + (this.s.calm ? 0 : waddle));
    this.feet.forEach((f, i) => f.setVisible(!stick).setRotation(walk ? (i ? step : -step) * 0.75 : up > 4 ? 0.5 : 0).setY(-15 - (walk ? Math.max(0, i ? Math.cos(this.walked) : -Math.cos(this.walked)) * 4 : 0)));
    this.head.setTexture(`quack.${this.cow ? 'moo' : 'head'}${open ? '.open' : ''}`).setRotation(nod + (walk ? Math.sin(this.walked * 2) * 0.1 : 0)).setX(20 + (walk ? Math.cos(this.walked * 2) * 2.5 : 0)).setScale(1 / RES, (open ? 1.12 : 1) / RES);
    this.wing.setRotation(flap);
    this.stick.clear();
    if (stick) this.stick.lineStyle(4, 0x8d93a8).beginPath().moveTo(this.x0, ground).lineTo(this.x0 + wave, ground - 30 * stick).strokePath().fillStyle(0x8d93a8).fillEllipse(this.x0, ground, 18, 5);
  }
  x0 = 0;
  bare(ground: number, wave: number): void { this.stick.clear().lineStyle(4, 0x8d93a8).beginPath().moveTo(this.x0, ground).lineTo(this.x0 + wave, ground - 28).strokePath().fillStyle(0x8d93a8).fillEllipse(this.x0, ground, 18, 5); }
  get mouth() { return { x: this.x + this.face * 24 * this.size, y: this.box.y - 62 * this.size }; }
  show(on: boolean): void { this.box.setVisible(on); this.stick.setVisible(on); }
}

// Three targets from the duck shoot. When the two have gone past, they get off their sticks and come along.
// The last one is late, falls over its own feet, and says something it should not.
export function ducksAct(s: RoomScene, put: Put, at: number, toast: { x: number; since: () => number }, ground: number): Act {
  const { audio } = s.host, calm = s.calm, once = events(), say = remarks(s, put), start = arrives('ducks');
  const flock = [0, 1, 2].map((i) => { const d = new Duck(s, put, at - 330 + i * 70, [0.92, 0.8, 0.7][i]!, i === 2); d.x0 = d.x; d.show(false); return d; });
  const bread = put(s.add.rectangle(0, 0, 15, 13, 0xc98d4b).setStrokeStyle(2.6, 0x8a5a2b).setDepth(7.6).setVisible(false));
  let opened = -1, clock = 0;
  return { update(w, x, secs, time) {
    const T = w - start, wren = x - BESIDE;
    if (x < at - 470 || x > at + 1350) { flock.forEach((d) => d.show(false)); bread.setVisible(false); return null; }
    if (opened < 0) opened = w;
    clock = w - opened;
    const fed = toast.since() > 5.4;
    flock.forEach((d, i) => {
      const t = clock - 0.35 - i * 0.22;
      d.show(t > 0);
      if (t <= 0) return;
      if (d.away < 0) {
        // still a target: it flips up, and slides to and fro with the others
        const rise = calm ? 1 : pop(t * 2.6), slide = calm ? 0 : Math.sin(clock * 1.9) * 13;
        once(`up${i}`, true, () => audio.play('tock'));
        d.x0 = d.x = at - 330 + i * 70 + slide;
        d.face = 1;
        d.pose(ground, { up: 14 * rise, stick: rise, turn: calm ? 0 : (1 - rise) * 1.3 }, secs);
        if (wren > d.x + 34) d.away = clock;
        return;
      }
      const u = clock - d.away, wait = i === 2 ? 0.75 : 0, HOP = 0.4 + wait, DOWN = HOP + (calm ? 0.01 : 0.46), SHAKEN = DOWN + (i === 2 ? 0.1 : 0.42), wobble = calm ? 0 : Math.sin(u * 26) * 9 * Math.exp(-Math.max(0, u - HOP) * 2.2);
      say(`q${i}`, i === 2 ? '!' : '?', u - (i === 2 ? 0.42 : 0.02), i === 2 ? 0.5 : 0.42, d.x + 14, ground - 74, 26);
      if (u < HOP) {
        // where are they going?
        d.face = i === 2 && u < 0.4 ? -1 : 1;
        d.pose(ground, { up: 14, stick: 1, nod: -0.25, squash: 0.22 * ramp(u, HOP - 0.16, HOP) }, secs);
        return;
      }
      d.bare(ground, wobble);
      if (u < DOWN) {
        const k = (u - HOP) / (DOWN - HOP);
        once(`hop${i}`, true, () => { audio.play('twang'); s.fx.spark(d.x0, ground - 24, 4); });
        d.x = d.x0 + 26 * k;
        d.pose(ground, { up: 14 * (1 - k) + Math.sin(k * Math.PI) * 38, flap: calm ? 0 : Math.sin(u * 46) * 0.9 + 0.5, squash: -0.14 * Math.sin(k * Math.PI), nod: -0.3 }, secs);
        d.bare(ground, wobble);
        return;
      }
      once(`down${i}`, true, () => { audio.play('land'); s.fx.step(d.x, ground); });
      if (u < SHAKEN) {
        const k = (u - DOWN) / (SHAKEN - DOWN), shake = calm ? 0 : Math.sin(u * 44) * (1 - k);
        d.pose(ground, { turn: shake * 0.16, flap: shake * 0.5 + 0.2, squash: 0.2 * (1 - k) ** 2 * Math.cos(k * 12), nod: shake * 0.25 }, secs);
        d.bare(ground, wobble);
        return;
      }
      // and off, into line. The last one runs too fast for its feet
      const run = u - SHAKEN, trip = i === 2 && !calm ? run - 0.55 : -1;
      if (trip > 0 && trip < 1.15) {
        const k = clamp(trip / 0.6);
        once('trip', true, () => audio.play('whoosh')); once('flat', k >= 1, () => { audio.play('bonk'); s.fx.land(d.x, ground, 0.35); });
        d.x += (1 - k) * 260 * secs;
        d.pose(ground, k < 1 ? { up: Math.sin(k * Math.PI) * 26, turn: k * Math.PI * 2, flap: Math.sin(u * 40) } : { squash: 0.34 * (1 - ramp(trip, 0.85, 1.1)), nod: 0.55 * (1 - ramp(trip, 0.85, 1.1)), flap: 0.35 }, secs);
        d.bare(ground, wobble);
        return;
      }
      const spoke = T - [-2.3, -1.2, 0.15][i]!, talking = spoke > 0 && spoke < 0.55, line = wren - 66 - i * 60, goal = fed ? toast.x - 78 + i * 76 : line, was = d.x;
      const fast = fed ? 250 : i === 2 ? 235 : 185, gap = goal - d.x;
      // once in line it simply walks with them
      d.x += Math.abs(gap) < 5 ? gap : Math.sign(gap) * Math.min(Math.abs(gap), fast * secs);
      const speed = secs ? Math.abs(d.x - was) / secs : 0, still = speed < 8, there = fed && Math.abs(gap) < 5;
      d.face = !still && d.x < was - 0.4 ? -1 : 1;
      // everybody turns round. The last one does too: who said that?
      if (still && !fed) { if (i < 2 && between(T, 0.75, 2.45)) d.face = -1; if (i === 2 && between(T, 1.25, 1.95)) d.face = -1; }
      const peck = there && !calm ? Math.max(0, Math.sin(time * 7 + i * 2)) ** 2 : 0, proud = i === 2 && there;
      d.pose(ground, { walk: still ? 0 : 5 + speed * 0.075, open: talking, nod: talking ? -0.35 : proud ? -0.15 : peck * 1.15, squash: talking && !calm ? -0.1 * Math.sin((spoke / 0.55) * Math.PI) : 0, flap: talking && !calm ? Math.sin(spoke * 30) * 0.4 : 0 }, secs);
      d.bare(ground, wobble);
      once(`say${i}`, spoke > 0, () => audio.play('quack'));
      say(`say${i}`, i === 2 ? 'Moo.' : 'Quack.', spoke, i === 2 ? 2.5 : 1.15, d.mouth.x - 26, d.mouth.y - 6, i === 2 ? 30 : 23);
      if (proud && !calm) { bread.setVisible(true).setPosition(d.x + 12, ground - 58 + Math.sin(time * 3) * 1.5).setRotation(Math.sin(time * 3) * 0.12); }
    });
    if (T < 0.55 || T > 3.4) return null;
    // the two of them have heard it as well
    const back = T < 2.3 && T > 0.6;
    return { hero: { x, frame: T > staysFor('ducks') ? undefined : back ? (T > 1.5 && !calm ? `chuckle${Math.floor(T * 6) % 2}` : 'look') : 'idle', face: back ? -1 : 1 }, pal: { x: wren, face: back ? -1 : 1 } };
  } };
}

// A glove on a spring, in a box. It cannot help itself, and it is sorry.
export function gloveAct(s: RoomScene, put: Put, at: number, ground: number): Act & { hitAt: number; homeAt: () => number; flower: Img; given: () => boolean } {
  const { audio } = s.host, calm = s.calm, once = events(), say = remarks(s, put), start = arrives('glove'), stay = staysFor('glove');
  const bx = at - 40, top = ground - 56, HIT = 2.3, SEEN = 0.95, FLINCH = SEEN + 2, TAKE = SEEN + 3.15, PAT = [SEEN + 3.85, SEEN + 4.25];
  const coil = put(s.add.graphics().setDepth(7.6)), fist = put(s.add.image(bx, top, 'fist').setOrigin(0.51, 0.9).setScale(1 / RES).setDepth(7.8).setVisible(false));
  const lid = put(s.add.rectangle(bx + 40, top + 2, 82, 7, 0x8a2f3c).setStrokeStyle(2, 0x33213d).setOrigin(1, 0.5).setDepth(8.05).setVisible(false)), box = put(s.add.image(bx, ground, 'fistbox').setOrigin(0.5, 1).setScale(1 / RES).setDepth(8).setVisible(false));
  const flower = put(s.add.image(0, 0, 'flower').setOrigin(0.5, 0.95).setScale(0.95 / RES).setDepth(7.9).setVisible(false)), heart = put(s.add.image(0, 0, 'heart').setScale(1 / RES).setDepth(12).setVisible(false));
  // where it is and how fast it moves: everything is a pull on the spring, so it never stops quite where it should
  const p = { x: 0, h: -34, r: 0, vx: 0, vh: 0, vr: 0 };
  let opened = -1, given = false, lifted = 0;
  function wants(t: number, T: number): { x: number; h: number; r: number; hard?: number } {
    const inside = { x: 0, h: -34, r: 0 };
    if (calm) return T < SEEN + 0.6 ? inside : T < TAKE + 0.4 ? { x: -40, h: 34, r: -0.7 } : { x: 0, h: 70, r: 0 };
    if (T < SEEN) {
      if (t < 0.8) return inside;
      if (t < 1.75) return { x: Math.sin((t - 0.8) * 7) * 13, h: 32, r: Math.sin((t - 0.8) * 7) * 0.5 };
      if (t < HIT - 0.2) return { x: 0, h: 6, r: 0 };
      if (t < HIT + 0.06) return { x: 6, h: 206, r: 0.05, hard: 1500 };
      if (t < HIT + 0.75) return { x: 0, h: 84, r: 0 };
      // oh dear
      return t < HIT + 1.25 ? { x: 26, h: 78, r: 0.9 } : { x: 46, h: 30, r: 2.1 };
    }
    if (T < SEEN + 0.45) return { x: -8, h: 92, r: -0.25 };
    if (T < SEEN + 1.15) return inside;
    if (T < SEEN + 1.75) return { x: -14, h: 26, r: -0.35 };
    if (T < TAKE + 0.1) return { x: -44, h: 26 + Math.sin(T * 38) * 1.6, r: -1.05 };
    if (T < PAT[0]! - 0.12) return { x: Math.sin(T * 17) * 12, h: 88, r: Math.sin(T * 17) * 0.45 };
    if (T < PAT[1]! + 0.12) return { x: -92, h: PAT.some((q) => T > q - 0.03 && T < q + 0.1) ? 1 : 26, r: -2.75, hard: 420 };
    return { x: -8 + Math.sin(T * 7) * 17, h: 74, r: Math.sin(T * 7) * 0.5 };
  }
  return { hitAt: HIT, homeAt: () => (calm ? 0 : start + SEEN + 3.6), flower, given: () => given, update(w, x, secs, time) {
    const T = w - start;
    if (x < at - 470 || x > at + 900) { for (const o of [coil, fist, lid, box, heart]) o.setVisible(false); if (!given) flower.setVisible(false); return null; }
    if (opened < 0) opened = w;
    const t = w - opened, goal = wants(t, T), hard = goal.hard ?? 190, loose = goal.hard ? 26 : 10;
    for (let left = secs; left > 0; left -= 0.008) {
      const dt = Math.min(0.008, left);
      p.vx += ((goal.x - p.x) * hard - p.vx * loose) * dt; p.vh += ((goal.h - p.h) * hard - p.vh * loose) * dt; p.vr += ((goal.r - p.r) * 150 - p.vr * 11) * dt;
      p.x += p.vx * dt; p.h += p.vh * dt; p.r += p.vr * dt;
    }
    const land = calm ? 1 : pop(t * 2), gx = bx + p.x, gy = top - p.h, out = p.h > -26;
    box.setVisible(true).setScale(1 / RES, Math.max(0.05, land) / RES);
    lifted += ((out ? 1 : between(T, SEEN + 0.95, SEEN + 1.15) || between(t, 0.62, 0.8) ? 0.16 : 0) - lifted) * (1 - Math.exp(-secs * 22));
    lid.setVisible(true).setRotation(lifted * 1.95);
    fist.setVisible(out).setPosition(gx, gy).setRotation(p.r).setScale((1 - 0.22 * clamp(p.vh / 2600)) / RES, (1 + 0.3 * clamp(p.vh / 2600)) / RES);
    coil.clear().setVisible(out);
    if (out) {
      // the spring bends towards wherever the glove is
      const cuff = { x: gx - Math.sin(p.r) * 5, y: gy + Math.cos(p.r) * 5 }, bend = { x: bx, y: Math.min(top - 4, mix(top, cuff.y, 0.75) - Math.abs(p.r) * 26 - Math.abs(p.x) * 0.35) }, long = Math.max(5, Math.round((Math.hypot(bend.x - bx, bend.y - top) + Math.hypot(cuff.x - bend.x, cuff.y - bend.y) + 14) / 9));
      const point = (k: number) => ({ x: (1 - k) ** 2 * bx + 2 * k * (1 - k) * bend.x + k * k * cuff.x, y: (1 - k) ** 2 * (top + 10) + 2 * k * (1 - k) * bend.y + k * k * cuff.y });
      for (const [size, colour] of [[6, 0x33213d], [3, 0xe8dcc6]] as const) {
        coil.lineStyle(size, colour).beginPath();
        for (let i = 0; i <= long; i++) { const k = i / long, q = point(k), z = point(Math.min(1, k + 0.02)), y = point(Math.max(0, k - 0.02)), a = Math.atan2(z.y - y.y, z.x - y.x) + Math.PI / 2, side = i === 0 || i === long ? 0 : i % 2 ? 8 : -8; const c = { x: q.x + Math.cos(a) * side, y: q.y + Math.sin(a) * side }; if (i) coil.lineTo(c.x, c.y); else coil.moveTo(c.x, c.y); }
        coil.strokePath();
      }
    }
    if (!calm) {
      once('peek', t > 0.8, () => audio.play('tock'));
      once('hit', t > HIT && T < SEEN, () => { audio.play('shove'); s.quake(160, 0.006); s.fx.confetti(bx + 6, top - 196, 26); s.fx.ring(bx + 6, top - 190, 1.1, 2.2); });
      once('hide', T > SEEN + 0.45, () => audio.play('whoosh')); once('slam', T > SEEN + 0.72, () => { audio.play('land'); s.fx.crumble(bx - 36, top, 70); });
      once('creak', T > SEEN + 0.98, () => audio.play('tick'));
      once('flinch', T > FLINCH, () => { audio.play('jump'); s.hero.kick(-0.7); });
      PAT.forEach((q, i) => once(`pat${i}`, T > q, () => { audio.play('land'); s.hero.kick(0.75); }));
      say('shame', '...', t - HIT - 1.0, T < SEEN ? 1.6 : 0, gx + 26, gy - 28, 26);
      say('seen', '!', T - SEEN - 0.05, 0.45, gx - 4, gy - 66, 32);
      say('sorry', 'Sorry.', T - SEEN - 1.3, 1.5, bx + 6, top - 92, 25);
    } else say('sorry', 'Sorry.', T - SEEN - 1.3, 1.6, bx + 6, top - 116, 25);
    const holds = T > SEEN + 1 && T < TAKE;
    // from the glove to his cap
    const give = clamp((T - TAKE) / 0.42), a = p.r - 0.35, from = { x: gx + Math.sin(a) * 34, y: gy - Math.cos(a) * 34 };
    if (holds) flower.setVisible(out).setPosition(from.x, from.y).setRotation(calm ? 0 : a * 0.5 + Math.sin(time * 5) * 0.08);
    else if (T >= TAKE && !given) {
      const { cap } = s.hero;
      flower.setVisible(true).setDepth(10.5).setPosition(mix(from.x, cap.x, give), mix(from.y, cap.y, give) - Math.sin(give * Math.PI) * 30).setRotation(mix(0, cap.turn - TUCKED.turn, give) - (calm ? 0 : Math.sin(give * Math.PI) * 0.6)).setScale(mix(0.95, TUCKED.size, give) / RES);
      if (give >= 1) { given = true; audio.play('bench'); s.fx.spark(cap.x, cap.y - 8, 8); }
    }
    const love = T - SEEN - 4.3;
    heart.setVisible(love > 0 && love < 1.5).setPosition(x - 2 + (calm ? 0 : Math.sin(love * 5) * 5), ground - 62 - love * 22).setScale(Math.max(0.01, calm ? 1 : pop(love * 4)) / RES).setAlpha(1 - ramp(love, 0.9, 1.5));
    if (T < 0 || T > stay + 0.4) return null;
    const jump = !calm && T > FLINCH ? Math.sin(clamp((T - FLINCH) / 0.24) * Math.PI) * 13 : 0, back = calm ? 0 : 19 * ramp(T, FLINCH, FLINCH + 0.2) * (1 - ramp(T, SEEN + 2.65, SEEN + 3)), lean = 12 * ramp(T, SEEN + 2.75, SEEN + 3.1) * (1 - ramp(T, SEEN + 3.4, SEEN + 3.75));
    const frame = T > stay ? undefined : T < FLINCH ? (T < SEEN || T > SEEN + 1.2 ? 'look' : 'idle') : T < SEEN + 2.6 && !calm ? 'skid' : T < SEEN + 3.5 ? 'look' : T > SEEN + 4.5 && !calm ? `chuckle${Math.floor(T * 6) % 2}` : 'idle';
    return { hero: { x: x - back + lean, y: -jump, frame, face: 1 }, pal: { x: x - BESIDE - back * 0.55 } };
  } };
}
