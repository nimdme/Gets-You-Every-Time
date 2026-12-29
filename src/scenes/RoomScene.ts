import Phaser from 'phaser';
import { dropTextures, HOPS, LITE, makeTextures, PAIR, PAPER, RES, seeded, TALL, WALK_FRAMES } from '../art/textures.ts';
import { ODDITIES } from '../content/oddities.ts';
import { FALL_LINES, IDLE_LINES, KEEP, LATE_FALL_LINES, TUMBLE_LINES, type LineId } from '../content/story.ts';
import { Hazards } from './Hazards.ts';
import { Knock } from './Knock.ts';
import { ROOMS } from '../content/rooms/index.ts';
import { Pace } from '../core/pace.ts';
import { TILE } from '../core/room.ts';
import { DT, HANG, MOVE, orbitAngle, PLAYER, Sim, type Block, type SimEvent } from '../core/sim.ts';
import type { Input, Orbit, Point, RoomDef } from '../core/types.ts';
import { PALETTES } from '../art/palettes.ts';
import type { Game } from '../game.ts';
import { Backdrop } from './Backdrop.ts';
import { BESIDE, Companion } from './Companion.ts';
import { Effects } from './Effects.ts';
import { Flight } from './Flight.ts';
import { Film, ramp } from './Film.ts';
import { Hero, type HeroLook } from './Hero.ts';
import { Ride } from './Rides.ts';
import { Spring } from './Spring.ts';
import { Sway, type Passer } from './Sway.ts';
import { groundOf, looksLikeEdge, snowAt, type Ground } from '../core/ground.ts';
import type { Sound, Where } from '../audio/audio.ts';
import { Water } from './Water.ts';
import { Tunnel } from './Tunnel.ts';
import { build } from '../core/room.ts';
import { ending, found } from './Ending.ts';
import { credits } from './Credits.ts';
import { held } from './Held.ts';
import { TornPage } from './TornPage.ts';
import { interlude } from './Interlude.ts';
import { bothOverStillWater, reachesStillWater, reflection } from './Reflection.ts';
import { foreword, intro } from './Intro.ts';
import { Weather } from './Weather.ts';

const TITLE: Omit<RoomDef, 'chapter'> = { id: 'title', map: build(64, 18, [[2, 13, 1, 'P'], [0, 14, 64, '#', 4], [62, 13, 1, 'B']]), traps: [] };
export type Mode = 'title' | 'film' | 'arrive' | 'play' | 'falling' | 'flying' | 'leaving';
const RESPAWN = 0.34;
const ARRIVE = 1.5;
const LEAVE = 2.3;
// blends between [place, value] pairs
const along = (list: [number, number][], at: number) => {
  const i = list.findIndex(([x]) => x > at);
  if (i < 1) return (i ? list.at(-1)! : list[0]!)[1];
  const [x0, a] = list[i - 1]!, [x1, b] = list[i]!;
  return a + ((b - a) * (at - x0)) / (x1 - x0);
};
// Every wheel shows its arms, so you can see where each step is going.
function clockwork(arms: Orbit[], pale: number) {
  const { x, y, r, ticks = 0 } = arms[0]!, cx = x * TILE, cy = y * TILE, R = r * TILE;
  return (g: Phaser.GameObjects.Graphics, tick: number): void => {
    g.clear();
    if (ticks) {
      g.fillStyle(pale, 0.09).fillCircle(cx, cy, R + 40).lineStyle(7, pale, 0.42).strokeCircle(cx, cy, R + 40).lineStyle(2, pale, 0.25).strokeCircle(cx, cy, R + 28);
      g.lineStyle(8, pale, 0.42).strokeCircle(cx, cy - R - 62, 14).fillStyle(pale, 0.42).fillRect(cx - 7, cy - R - 50, 14, 9);
      for (let i = 0; i < ticks; i++) { const a = (i * Math.PI * 2) / ticks, long = i % (ticks / 4) ? 9 : 20; g.lineStyle(i % (ticks / 4) ? 2 : 5, pale, 0.5).lineBetween(cx + Math.sin(a) * (R + 26), cy - Math.cos(a) * (R + 26), cx + Math.sin(a) * (R + 26 - long), cy - Math.cos(a) * (R + 26 - long)); }
    } else {
      const teeth = Math.round(R / 11), turn = orbitAngle({ ...arms[0]!, phase: 0 }, tick), rim = R - 22;
      g.lineStyle(11, pale, 0.34).strokeCircle(cx, cy, rim).lineStyle(4, pale, 0.3).strokeCircle(cx, cy, rim * 0.42);
      for (let i = 0; i < teeth; i++) { const a = turn + (i * Math.PI * 2) / teeth; g.lineStyle(9, pale, 0.34).lineBetween(cx + Math.sin(a) * (rim + 5), cy - Math.cos(a) * (rim + 4), cx + Math.sin(a) * (rim + 13), cy - Math.cos(a) * (rim + 13)); }
    }
    for (const o of arms) { const a = orbitAngle(o, tick); g.lineStyle(ticks ? 7 : 6, pale, ticks ? 0.55 : 0.42).lineBetween(cx - Math.sin(a) * (ticks ? 26 : 0), cy + Math.cos(a) * (ticks ? 26 : 0), cx + Math.sin(a) * (R - 2), cy - Math.cos(a) * (R - 2)); }
    g.fillStyle(pale, 0.6).fillCircle(cx, cy, ticks ? 9 : 7);
  };
}
const NO_INPUT: Input = { left: false, right: false, jump: false };

// Only draws things. The actual rules are in core/sim.ts.
export class RoomScene extends Phaser.Scene {
  host: Game;
  sim!: Sim;
  mode: Mode = 'title';
  // for tests, used instead of the real controls
  script: Input[] | null = null;
  // for tests, plays faster but still tick by tick
  haste = 1;
  film: Film | null = null;
  pal!: Companion;
  palLight = 150;
  private weather!: Weather;
  hazards!: Hazards;
  private knock: Knock | null = null;
  // how often each hazard has got him
  private seen: Record<string, number> = {};
  private punched = 0;
  private fogAt = 0;
  private travel = 0;
  private windy = false;
  private tumbles = 0;
  private mirrorPal!: Phaser.GameObjects.Image;
  private clock = 0;
  private wait = 0;
  private stillFor = 0;
  private idleCount = 0;
  private fallCount = 0;
  private heldJump = false;
  private crouch = 0;
  private stepDust = 0;
  private prev = { x: 0, y: 0, bx: 0, by: 0, blocks: [] as Point[] };
  // world px
  view = { x: 480, y: 270, zoom: 1 };
  world: Phaser.GameObjects.GameObject[] = [];
  private blockViews: Phaser.GameObjects.Container[] = [];
  // the words that give way. lit: 0 to 1, how much one of them has his attention
  private shouted: Record<string, { chars: { o: Phaser.GameObjects.Text; x: number }[]; wait: number; lit: number }> = {};
  private drums: { img: Phaser.GameObjects.Image; shown: string; dip: Spring }[] = [];
  // signs and the lamps beside the benches. turn: how it hangs when nothing touches it
  private danglers: { o: Phaser.GameObjects.Text | Phaser.GameObjects.Image; x: number; y: number; turn: number; loose: number; sway: Sway; glow?: Phaser.GameObjects.Image }[] = [];
  private lanternSways: Sway[] = [];
  private balloonSway = new Spring(34, 2.8);
  private balloonWas = 0;
  private passer: Passer = { x: 0, y: 0, vx: 0, vy: 0 };
  // floors a trap is moving, and the ones that have just stopped
  private moving = new Map<string, { x: number; y: number }>();
  private settling = new Map<string, { x: Spring; y: Spring }>();
  private gloves = new Map<string, Spring>();
  private airborne = 0;
  private wasOpen = false;
  private wasSkidding = false;
  private stepped = 0;
  private lanternViews: Phaser.GameObjects.Container[] = [];
  benchGlows: Phaser.GameObjects.Image[] = [];
  private pictures: { img: Phaser.GameObjects.Image; x: number; y: number; near: number; sway: Sway }[] = [];
  field!: Phaser.GameObjects.Image;
  paperGlow!: Phaser.GameObjects.Image;
  private decoyViews: Phaser.GameObjects.Image[] = [];
  private mirrors: (Phaser.GameObjects.Container | null)[] = [];
  private mirrorHero!: Phaser.GameObjects.Image;
  private mirrorBalloon!: Phaser.GameObjects.Image;
  private ripples: Phaser.GameObjects.Graphics | null = null;
  water: Water | null = null;
  private rides = new Map<string, Ride>();
  // what he and Wren are riding on, and how far that has moved them
  private on: string | null = null;
  private palOn: string | null = null;
  private carriedBy = { x: 0, y: 0, turn: 0 };
  private bubbling = 0;
  private known: number[] = [];
  private wasDry = true;
  private popLine = false;
  keepsake!: Phaser.GameObjects.Image;
  private signs = new Map<string, Phaser.GameObjects.Text>();
  backdrop!: Backdrop;
  fx!: Effects;
  hero!: Hero;
  balloon!: Phaser.GameObjects.Image;
  glow!: Phaser.GameObjects.Image;
  private paper!: Phaser.GameObjects.TileSprite;
  cover!: Phaser.GameObjects.Rectangle;
  private curtain!: Phaser.GameObjects.Image;
  stage!: Phaser.GameObjects.Graphics;
  // 0 open, 1 closed
  private curtainAt = 0;
  private curtainTo = 0;
  private balloonLift = 0;
  // how long he has been flying, waiting for the voice to finish
  private hung = 0;
  // the balloon carries him through the room, when it is skipped
  private flight: Flight | null = null;
  // skipped, but somebody still has to find him
  private waitingForThem = false;
  // the camera may leave the room
  private free = false;
  private torn: TornPage | null = null;
  // rooms where it has already blown away
  private blown = '';
  // Long rooms are only drawn near the camera. By screen, left to right
  private spread: Phaser.GameObjects.Image[][] = [];
  private prints: Phaser.GameObjects.Ellipse[] = [];
  private wheels: { g: Phaser.GameObjects.Graphics; draw: (g: Phaser.GameObjects.Graphics, tick: number) => void }[] = [];
  still = 0;
  truth = 0;
  kidHop = 0;
  private handSide = 1;
  private handTurn = 1;
  // 1 is hand in hand
  private holding = 1;
  private awaited = false;
  private mirrorOld!: Phaser.GameObjects.Image;
  private mirrorKid!: Phaser.GameObjects.Image;
  private mirrorLight!: Phaser.GameObjects.Image;
  private tunnel: Tunnel | null = null;
  private fresh = false;
  private titleAt = 0;
  // starts at RES and drops if the machine is slow
  sharp = RES;
  private last = 0;
  // off in automated browsers so screenshots stay sharp. ?pace turns it back on
  private pace = new Pace(LITE || RES < 2 || (import.meta.env.DEV && navigator.webdriver && !new URLSearchParams(location.search).has('pace')) ? [RES] : [2, 1.5, 1]);
  staged = false;
  // a film with a bright picture, so the captions need something dark behind them
  bright = false;

  constructor(host: Game) { super('room'); this.host = host; }
  get calm() { return this.host.save.settings.reducedMotion; }

  create(): void {
    makeTextures(this, 1);
    this.backdrop = new Backdrop(this, 1);
    this.mirrorHero = this.add.image(0, 0, 'player.idle').setOrigin(0.5, 58 / 62).setDepth(0.8).setVisible(false);
    this.mirrorBalloon = this.add.image(0, 0, 'balloon').setOrigin(0.5, 0.23).setDepth(0.8).setVisible(false);
    this.mirrorPal = this.add.image(0, 0, 'kid').setOrigin(0.5, 126 / 130).setDepth(0.8).setVisible(false);
    this.mirrorLight = this.add.image(0, 0, 'glow').setDepth(0.7).setVisible(false);
    this.mirrorKid = this.add.image(0, 0, 'true.kid').setDepth(0.82).setVisible(false);
    this.mirrorOld = this.add.image(0, 0, 'true.old').setDepth(0.81).setVisible(false);
    this.fx = new Effects(this);
    this.pal = new Companion(this);
    this.weather = new Weather(this);
    this.hazards = new Hazards(this, this.fx, { thud: (x, y) => { if (Math.abs(x - this.view.x) < 700) { this.quake(130, 0.005); this.hear('land', x); } if (Math.abs(x - this.view.x) < 300) this.host.buzz('crumble'); void y; }, tick: (x, odd) => { if (Math.abs(x - this.view.x) < 760) this.hear(odd ? 'tick' : 'tock', x); } });
    this.hero = new Hero(this);
    this.paper = this.add.tileSprite(0, 0, 1000, 580, 'paper').setOrigin(0).setDepth(40);
    this.glow = this.add.image(0, 0, 'glow').setDepth(0).setScale(1.5 / RES);
    this.balloon = this.add.image(0, 0, 'balloon').setOrigin(0.5, 0.23).setScale(1 / RES).setDepth(5);
    this.cover = this.add.rectangle(0, 0, 1000, 580, 0x1f1429).setOrigin(0).setDepth(50).setAlpha(0);
    this.curtain = this.add.image(0, 0, 'curtain').setOrigin(0).setScale(1 / RES).setDepth(70).setVisible(false);
    this.stage = this.add.graphics().setDepth(58).setVisible(false);
    this.field = this.add.image(0, 0, 'field').setOrigin(0).setScale(1 / RES).setDepth(3).setVisible(false);
    this.paperGlow = this.add.image(0, 0, 'glow').setDepth(59).setVisible(false);
    this.keepsake = this.add.image(0, 0, 'drawing.us').setScale(1 / PAPER.res).setDepth(60).setVisible(false);
    this.load_(ROOMS[0]!, 0);
    this.host.ready();
  }

  load_(def: RoomDef, attempt: number, lanterns: Point[] = [], bench = -1, blend?: { to: number; from: number; until: number }): void {
    for (const o of this.world) o.destroy();
    this.world = [];
    this.wheels = [];
    this.spread = [];
    this.prints = [];
    this.torn = null;
    this.shouted = {};
    this.knock = null;
    this.punched = 0;
    this.free = this.waitingForThem = false;
    this.flight = null;
    if (this.blown && this.blown !== def.id) this.blown = '';
    this.rides.clear();
    this.danglers = [];
    for (const m of [this.moving, this.settling, this.gloves]) m.clear();
    this.balloonSway.rest();
    this.airborne = 0;
    this.wasOpen = this.wasSkidding = this.pal.leaning = false;
    this.on = this.palOn = null;
    this.carriedBy = { x: 0, y: 0, turn: 0 };
    this.pal.ride = { x: 0, y: 0 };
    this.signs.clear();
    this.fx.calm = this.calm;
    if (def.chapter !== this.backdrop.chapter) {
      makeTextures(this, def.chapter);
      this.backdrop.destroy();
      this.backdrop = new Backdrop(this, def.chapter);
    }
    this.backdrop.settle(def.dark);
    this.backdrop.wrap = def.map[0]!.length > 96;
    const odd = ODDITIES[def.id];
    this.backdrop.lose(odd);
    if (def.quiet) this.backdrop.lights = 0;
    this.host.audio.chapter(def.chapter);
    const sim = (this.sim = new Sim(def, attempt, { lanterns, bench, net: this.host.save.settings.net, heard: this.host.told }));
    if (blend) makeTextures(this, blend.to);
    const here = `ch${def.chapter}`, mixing = seeded(41);
    const paint = Array.from({ length: sim.room.cols + 2 }, (_, i) => (blend && mixing() < (i - blend.from) / (blend.until - blend.from) ? `ch${blend.to}` : here));
    const ch = here;
    const { solid, blocks, rows, cols } = sim.room;
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.world.push(o); return o; };
    const plain = blocks.filter((b) => !def.looks?.[b.id] && !def.words?.[b.id]);
    const filled = (x: number, y: number) => {
      if (y < 0 || y >= rows || x < 0 || x >= cols) return false;
      return solid[y]![x]! || plain.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
    };
    const tile = (x: number, y: number, ox = 0, oy = 0) =>
      this.add.image((x - ox) * TILE, (y - oy) * TILE, filled(x, y - 1) ? `${paint[x]}.fill` : `${paint[x]}.top${x % 2}`).setOrigin(0).setScale(1 / RES);
    const wide = cols > 96, part = (o: Phaser.GameObjects.Image, x: number) => { keep(o); if (wide) (this.spread[Math.floor(x / 32)] ??= []).push(o); return o; };
    solid.forEach((row, y) => row.forEach((s, x) => { if (s) part(tile(x, y).setDepth(1), x); }));
    const cap = (x: number, y: number) => keep(this.add.image(x * TILE, y * TILE - 5, 'cap').setOrigin(0).setScale(1 / RES).setDepth(3));
    if (def.snow) {
      solid.forEach((row, y) => row.forEach((s, x) => { if (s && !filled(x, y - 1)) cap(x, y); }));
      for (const b of blocks) if (def.unseen?.includes(b.id)) for (let x = b.x; x < b.x + b.w; x++) cap(x, b.y);
    }
    if (def.snowfall && wide) solid.forEach((row, y) => row.forEach((s, x) => {
      const deep = this.settled(x);
      if (s && !filled(x, y - 1) && deep > 0) part(this.add.image(x * TILE, y * TILE, 'cap').setOrigin(0, 5 / 14).setScale(1 / RES, deep / RES).setDepth(3), x);
    }));
    // one extra tile each side, or a camera shake shows where the ground ends
    solid.forEach((row, y) => {
      for (const [x, past] of [[0, -1], [cols - 1, cols]] as const) {
        if (row[x]) keep(this.add.image(past * TILE, y * TILE, filled(x, y - 1) ? `${paint[x]}.fill` : `${paint[x]}.top${Math.abs(past) % 2}`).setOrigin(0).setScale(1 / RES).setDepth(1));
      }
    });

    const face = (b: Block) => {
      const shape = blocks.find((s) => s.id === b.id), look = def.looks?.[b.id];
      const view = keep(this.add.container(b.x, b.y).setDepth(b.ghost ? 12 : 2));
      if (look) {
        const back = def.belts?.some((q) => q.speed < 0 && q.blocks.includes(b.id));
        let ride = this.rides.get(b.id);
        if (!ride) this.rides.set(b.id, (ride = new Ride(look, b.w, !!back, this.rides.size)));
        view.add(ride.view(this));
      } else if (def.words?.[b.id]) {
        const t = this.add.text(b.w / 2, -8, def.words[b.id]!, { fontFamily: 'Rye, Georgia, serif', fontSize: '40px', color: def.chapter === 5 ? '#8a2f3c' : PALETTES[def.chapter]!.trimA, resolution: RES }).setOrigin(0.5, 0);
        t.setScale(b.w / t.width, 0.92);
        const goes = def.traps.flatMap((q) => ('landOn' in q.when && q.when.landOn === b.id ? q.actions : [])).find((a) => a.do === 'drop' && a.block === b.id);
        if (goes) {
          // letter by letter, so it can go to pieces under him
          const chars = [...def.words[b.id]!].map((c) => this.add.text(0, -8, c, t.style.toJSON() as Phaser.Types.GameObjects.Text.TextStyle).setResolution(RES).setOrigin(0.5, 0)), size = b.w / chars.reduce((n, c) => n + c.width, 0);
          let x = 0;
          for (const c of chars) { c.setScale(size, 0.92).setX(x + (c.width * size) / 2); x += c.width * size; }
          this.shouted[b.id] = { chars: chars.map((o) => ({ o, x: o.x })), wait: goes.delay ?? 0, lit: 0 };
          view.add(chars); t.destroy();
        } else view.add(t);
        view.add([ this.add.rectangle(0, 0, b.w, 2.5, 0xffffff, 0.55).setOrigin(0)]);
      } else if (shape) {
        const drum = def.drums?.some((d) => d.block === b.id);
        for (let y = shape.y + Number(!!drum); y < shape.y + shape.h; y++) for (let x = shape.x; x < shape.x + shape.w; x++) view.add(tile(x, y, shape.x, shape.y));
        // ground without snow on it would give a trick floor away
        if (def.snow && !drum && !def.unseen?.includes(b.id)) for (let x = shape.x; x < shape.x + shape.w; x++) view.add(this.add.image((x - shape.x) * TILE, -5, 'cap').setOrigin(0).setScale(1 / RES));
        if (def.snowfall && wide) for (let x = shape.x; x < shape.x + shape.w; x++) if (this.settled(x) > 0) view.add(this.add.image((x - shape.x) * TILE, 0, 'cap').setOrigin(0, 5 / 14).setScale(1 / RES, this.settled(x) / RES));
      } else { this.gloves.set(b.id, new Spring(260, 9)); view.add(this.add.image(b.w / 2, 0, 'glove').setOrigin(0.5, 0).setScale(1 / RES).setFlipX(!!def.props?.find((p) => p.id === b.id)?.flip)); }
      if (def.blinks?.some((f) => f.block === b.id)) for (const bx of [4, b.w / 2, b.w - 4]) view.add(this.add.image(bx, b.h + 5, `${ch}.bulb`).setScale(1 / RES));
      return view;
    };
    this.blockViews = sim.state.blocks.map(face);
    this.drums = sim.state.drums.map((d, i) => {
      const n = sim.state.blocks.findIndex((b) => b.id === d.block), b = sim.state.blocks[n]!, img = this.add.image(b.w / 2, TILE, `drum.${d.skin}`).setOrigin(0.5, 1).setScale(1 / RES), { label } = def.drums![i]!;
      this.blockViews[n]!.add(img);
      if (label) this.blockViews[n]!.add(this.add.text(b.w / 2, 19, label, { fontFamily: 'Gochi Hand, cursive', fontSize: '21px', color: '#8a2f3c', backgroundColor: '#fff3dc', padding: { x: 6, y: 0 }, resolution: RES }).setOrigin(0.5).setAngle(-3));
      return { img, shown: d.skin, dip: new Spring(520, 10) };
    });
    this.hero.inside = sim.state.player.inside;
    this.known = sim.state.blocks.map(() => 0);
    this.wasDry = true;
    this.popLine = false;

    const wet = def.water !== undefined;
    // ground that goes down into the water has no reflection, and one would give a trick floor away
    const sunk = (b: Block) => !def.looks?.[b.id] && b.y + b.h > def.water! * TILE + 1;
    this.mirrors = sim.state.blocks.map((b) => (wet && !sunk(b) && (!def.pool || def.looks?.[b.id]) && !def.unreal?.includes(b.id) ? face(b).setScale(1, -1).setAlpha(0.6).setDepth(0.8) : null));
    this.mirrorHero.setVisible(wet);
    this.mirrorBalloon.setVisible(wet);
    this.ripples = null;
    this.water = null;
    if (wet) {
      const y = def.water! * TILE;
      this.water = new Water(this, keep, y, cols * TILE, rows * TILE + 20, (x) => { const cx = Math.floor(x / TILE), cy = Math.floor(def.water!); return cx < 0 || cx >= cols || !!solid[cy]?.[cx] || plain.some((b) => cx >= b.x && cx < b.x + b.w && cy >= b.y && cy < b.y + b.h); }, (loud) => { if (this.mode !== 'title' && Math.random() < 0.3 + loud * 0.5) this.host.audio.play('plip'); });
      this.water.calm = this.calm;
      this.ripples = keep(this.add.graphics().setDepth(0.9));
    }
    this.decoyViews = (def.decoys ?? []).map((d) => keep(this.add.image((d.x + 0.5) * TILE, (d.y + 0.5) * TILE, 'balloon').setOrigin(0.5, 0.23).setDepth(5)));
    for (const d of (def.drums ?? []).filter((q) => q.bell)) {
      const b = blocks.find((q) => q.id === d.block)!;
      keep(this.add.image((b.x + b.w / 2) * TILE, b.y * TILE, 'striker').setOrigin(0.5, 1).setScale(1 / RES).setDepth(0));
    }
    for (const s of def.signs ?? []) {
      let foot = Math.ceil(s.y);
      while (foot < rows && !filled(Math.floor(s.x), foot)) foot++;
      keep(this.add.rectangle(s.x * TILE, s.y * TILE, 5, (foot - s.y) * TILE, 0x33213d).setOrigin(0.5, 0).setDepth(-1));
      const turn = s.id === 'low' ? 2 : -2, board = keep(this.add.text(s.x * TILE, s.y * TILE, s.text, {
        fontFamily: 'Rye, Georgia, serif', fontSize: '15px', color: '#33213d', backgroundColor: '#fbe6c2', padding: { x: 8, y: 5 }, resolution: RES,
      }).setOrigin(0.5).setDepth(0).setAngle(turn));
      this.signs.set(s.id, board);
      this.danglers.push({ o: board, x: s.x * TILE, y: s.y * TILE + 30, turn: (turn * Math.PI) / 180, loose: 0.35, sway: new Sway(90, 70, 4) });
    }
    this.pictures = (def.pictures ?? []).map(({ id, x, y }) => {
      const px = (x + 0.5) * TILE, py = (y + 1) * TILE;
      keep(this.add.rectangle(px, py, 4, 46, 0x33213d).setOrigin(0.5, 1).setDepth(0));
      const img = keep(this.add.image(px, py - 34, `drawing.${id}`).setOrigin(0.5, 1).setDepth(1));
      if (id === 'torn' && this.blown !== def.id) {
        this.torn = new TornPage(this, keep);
        this.torn.onRip = () => { this.blown = def.id; this.host.audio.play('paper'); this.host.audio.play('wind'); if (!this.calm) this.fx.spark(px + 20, py - 90, 5); };
      }
      return { img, x: px, y: py, near: 0, sway: new Sway(95, 40, 3) };
    });
    for (const [x, y, ...items] of odd?.things ?? []) keep(this.add.image((x + 0.5) * TILE, (y + 1) * TILE + 1, `${here}.odd.${items[attempt % items.length]}`).setOrigin(0.5, 0.98).setScale(1 / RES).setDepth(-0.5));
    for (const s of def.scenery ?? []) keep(this.add.image((s.x + 0.5) * TILE, (s.y + 1) * TILE + 1, `${here}.shut.${s.id}`).setOrigin(0.5, 1).setScale(1 / RES).setDepth(-1).setFlipX(!!s.flip));
    for (const w of def.winds ?? []) {
      const [x, y, ww, h] = [w.x * TILE, w.y * TILE, w.w * TILE, w.h * TILE];
      let foot = w.y + w.h;
      while (foot < rows && !filled(Math.floor(w.x + w.w / 2), foot)) foot++;
      keep(this.fx.steam(x, y, ww, h, 170));
      for (let vx = x + 30; vx < x + ww; vx += 60) keep(this.add.image(vx, Math.min(foot * TILE, rows * TILE), 'vent').setOrigin(0.5, 1).setScale(1 / RES).setDepth(2));
    }
    this.benchGlows = (def.benches ?? []).map((b, i) => {
      const x = (b.x + 0.5) * TILE, y = (b.y + 1) * TILE;
      keep(this.add.image(x, y + 1, 'bench').setOrigin(0.42, 1).setScale(1 / RES).setDepth(0));
      const lamp = keep(this.add.image(x + 32.6, y - 57, 'bench.lamp').setOrigin(0.5, 12 / 14).setScale(1 / RES).setDepth(0)), glow = keep(this.add.image(x + 33, y - 58, 'glow').setScale(0.9 / RES).setDepth(3).setAlpha(i <= bench ? 1 : 0));
      this.danglers.push({ o: lamp, x: x + 33, y: y - 34, turn: 0, loose: 0.8, sway: new Sway(80, 90, 4), glow });
      return glow;
    });
    for (const o of (def.orbits ?? []).filter((q, i, all) => all.findIndex((z) => z.x === q.x && z.y === q.y) === i)) {
      const g = keep(this.add.graphics().setDepth(-2)), [cx, cy, cr] = [o.x * TILE, o.y * TILE, o.r * TILE], pale = Phaser.Display.Color.HexStringToColor(PALETTES[def.chapter]!.trimA).color;
      if (!def.looks?.[o.block]) { this.wheels.push({ g, draw: clockwork(def.orbits!.filter((q) => q.x === o.x && q.y === o.y), pale) }); continue; }
      g.lineStyle(5, pale, 0.22).strokeCircle(cx, cy, cr).lineStyle(2, pale, 0.16);
      for (let i = 0; i < 8; i++) g.lineBetween(cx, cy, cx + Math.cos((i * Math.PI) / 4) * cr, cy + Math.sin((i * Math.PI) / 4) * cr);
    }
    this.lanternViews = lanterns.map((l) => {
      const v = keep(this.add.container(l.x, l.y).setDepth(6));
      v.add([this.add.image(0, 0, 'glow').setScale(1.1 / RES), this.add.image(0, 0, 'lantern').setScale(1 / RES)]);
      return v;
    });
    this.lanternSways = lanterns.map(() => new Sway(75));
    this.hazards.load(sim, keep);
    this.clock = 0;
    this.stillFor = 0;
    this.crouch = 0;
    this.balloonLift = 0;
    this.staged = this.bright = false;
    this.fogAt = attempt ? 1 : 0; // don't lift the fog on a retry
    this.travel = 0;
    this.windy = false;
    this.palLight = 150;
    this.awaited = false;
    this.still = this.truth = this.kidHop = 0;
    this.cameras.main.setRotation(0);
    for (const o of [this.mirrorOld, this.mirrorKid, this.mirrorLight]) o.setVisible(false);
    this.mirrorPal.setVisible(wet && !!def.companion);
    const p = sim.state.player;
    this.hero.settle(p.x + PLAYER.w / 2, p.y + PLAYER.h);
    this.hero.setVisible(true);
    this.hero.img.clearTint();
    this.pal.show(!!def.companion);
    this.pal.alpha(1);
    this.pal.place(p.x + PLAYER.w / 2 - BESIDE, p.y + PLAYER.h);
    this.remember();
    this.view.zoom = 1;
    this.aim(1, true);
    this.fresh = true;
    dropTextures(this, [def.chapter, blend?.to ?? def.chapter]);
  }

  toTitle(): void {
    this.film = null;
    this.keepsake.setVisible(false);
    this.mode = 'title';
    this.stage.setVisible(false);
    this.field.setVisible(false);
    this.paperGlow.setVisible(false);
    this.curtainAt = this.curtainTo = 0;
    this.cover.setAlpha(0);
    this.haste = 1;
    this.hero.setDepth(10);
    this.balloon.setDepth(5);
    const { room, attempt, finished } = this.host.save, chapter = finished && !room && !attempt ? 5 : ROOMS[room]!.chapter;
    this.load_({ ...TITLE, chapter, ...(chapter === 2 && { dark: 0.3 }), ...(chapter === 4 && { snow: true }), ...(chapter === 3 && { snowfall: [-60, 40] as [number, number] }) }, 0);
    this.hero.setVisible(false);
    this.titleAt = 0;
  }
  enter(chapter: number, from: Point, swap: () => void): void { this.tunnel ??= new Tunnel(this, chapter, from, swap); }

  begin(index: number, arrive: boolean): void {
    const { attempt, lanterns, bench } = this.host.save;
    const def = ROOMS[index]!;
    this.load_(def, attempt, lanterns, bench);
    this.cover.setAlpha(0);
    this.curtainTo = 0;
    this.stage.setVisible(false);
    this.film = null;
    this.hero.setDepth(10);
    this.host.audio.setMood(def.quiet ? 'clock' : 'tune');
    this.host.audio.around(def);
    if (def.stillWater) this.host.audio.ready('water');
    this.mode = arrive ? 'arrive' : 'play';
    this.wait = ARRIVE;
    if (def.chapter === 5) this.host.audio.prepare();
    if (!this.tunnel) this.greet();
    // skipped the room that teaches it
    if (index > 1 && !def.noGlide && !this.host.save.floated && def.chapter === 1) this.host.teach();
    const newest = this.lanternViews.at(-1);
    if (!arrive && attempt > 0 && newest) {
      this.fx.spark(newest.x, newest.y, 14);
      this.fx.ring(newest.x, newest.y, 0.45, 2.4);
      if (!this.calm) this.tweens.add({ targets: newest, scale: { from: 0, to: 1 }, duration: 480, ease: 'Back.easeOut' });
    }
  }
  private greet(): void {
    const { attempt } = this.sim, { captions, save } = this.host;
    const opening = this.sim.def.opening?.[attempt] as LineId | undefined;
    if (opening && this.host.tell(opening)) { /* first time here */ }
    else if (this.sim.def.quiet) return;
    else if (attempt >= 2 && attempt % 3 === 2 && !captions.busy) {
      const lines = this.sim.def.chapter > 2 ? LATE_FALL_LINES : FALL_LINES;
      captions.say(lines[this.fallCount++ % lines.length]!);
    }
    if (save.room === 0 && attempt === 0) this.host.hint('Arrow keys or A / D to move, Space to jump', 'Use the buttons to move and jump');
  }

  intro(first: boolean, done: () => void): void {
    this.host.audio.around(null);
    this.load_(ROOMS[0]!, 0);
    this.mode = 'film';
    const open = () => { this.film = intro(this, () => { this.film = null; done(); }); };
    if (first) this.film = foreword(this, () => { this.host.skipHint(); open(); }); else open();
  }

  hill(chapter: number, falls: number, next: number, done: () => void): void { interlude(this, chapter, falls, next, done); }
  ending(falls: number, done: () => void): void { this.host.audio.around(null); ending(this, falls, done); }
  credits(falls: number, done: () => void): void { this.host.audio.around(null); credits(this, falls, done); }
  startX(def: RoomDef): number {
    const p = new Sim(def).state.player;
    return p.x + PLAYER.w / 2;
  }

  override update(_: number, ms: number): void {
    const held = this.host.controls.read();
    if (this.host.menu.open && this.mode !== 'title') return;
    const secs = Math.min(ms / 1000, 0.1);
    const now = performance.now(), sharp = this.pace.frame(now - this.last);
    this.last = now;
    if (sharp) this.sharpen(sharp);
    this.world_(secs, held);
    // a new room was just built, so draw it now or you see it half done for a frame
    if (this.fresh) { this.fresh = false; this.world_(DT, held); }
    // keep this last so it lines up with what it covers
    if (this.tunnel && !this.tunnel.update(secs)) { this.tunnel = null; if (this.mode === 'arrive' || this.mode === 'play') this.greet(); }
  }
  private sharpen(to: number): void {
    const cam = this.cameras.main, { x, y } = cam.midPoint, zoom = cam.zoom / this.sharp;
    this.sharp = to;
    this.scale.resize(960 * to, 540 * to);
    cam.setZoom(zoom * to).centerOn(x, y);
  }
  private world_(secs: number, held: Input): void {
    this.host.tick(secs);
    const pressed = held.jump && !this.heldJump;
    this.heldJump = held.jump;
    const move = secs * 1.9;
    this.curtainAt += Math.max(-move, Math.min(move, this.curtainTo - this.curtainAt));

    if (this.mode === 'film') {
      if (pressed && this.film!.time > 0.6 && !this.film!.locked && this.film!.hold === null) this.host.skipHint();
      this.film!.update(secs);
      return;
    }
    if (this.mode === 'title') {
      this.titleAt += secs;
      this.cover.setAlpha(1 - Phaser.Math.Clamp(this.titleAt / 0.9, 0, 1));
      this.aim(secs, true, { x: 900 - (this.calm ? 0 : 420 * Math.cos(this.titleAt * 0.03)), y: 270 });
      this.draw(1, secs, true);
      return;
    }
    if (this.mode === 'arrive') { this.arrive(secs); return; }
    if (this.mode === 'leaving') { this.leave(secs); return; }
    if (this.mode === 'flying') { if (this.flight!.update(secs)) this.landed(); return; }
    if (this.mode === 'falling') {
      this.wait -= secs;
      const { knock } = this;
      if (knock) {
        if (pressed) this.wait = Math.min(this.wait, knock.skip());
        this.clock += secs * knock.pace;
        while (this.clock >= DT) { this.clock -= DT; this.remember(); this.sim.idle(); }
        this.punched *= Math.exp(-secs * 5);
        this.cameras.main.setZoom(this.sharp * this.view.zoom * (1 + this.punched));
        this.draw(this.clock / DT, secs, true);
        knock.update(secs);
      } else this.draw(1, secs);
      this.cover.setAlpha(Math.max(this.stifled, Phaser.Math.Clamp(1 - this.wait / 0.18, 0, 1)));
      if (this.wait <= 0) this.host.retry();
      return;
    }
    if (this.mode === 'play') {
      this.clock += secs * (this.host.save.settings.slow ? 0.75 : 1) * this.haste;
      while (this.clock >= DT && this.mode === 'play') {
        this.clock -= DT;
        this.remember();
        if (!this.truth && !this.awaited && reachesStillWater(this)) this.awaited = true;
        const input = this.awaited || this.waitingForThem ? NO_INPUT : this.script ? (this.script.shift() ?? NO_INPUT) : held;
        this.stoodOn = this.sim.state.player.on;
        this.sim.step(input);
        for (const e of this.sim.events) this.react(e);
        this.mount();
        this.watchIdle(input);
      }
      if (this.mode === 'play' && this.awaited && bothOverStillWater(this)) reflection(this, () => { this.awaited = false; this.mode = 'play'; });
    }
    if (this.mode === 'play' && this.waitingForThem && !this.host.captions.keeping) { this.waitingForThem = false; found(this, () => this.host.advance()); return; }
    this.aim(secs);
    this.draw(this.mode === 'play' ? this.clock / DT : 1, secs);
    const p = this.sim.state.player;
    this.host.floating(this.mode === 'play' && p.gliding ? secs : 0, p.x + PLAYER.w / 2 - this.left, p.y - this.top);
  }

  private arrive(secs: number): void {
    this.wait -= secs;
    const p = this.sim.state.player, k = Phaser.Math.Clamp(1 - this.wait / ARRIVE, 0, 1);
    const high = 330 * (1 - k) ** 1.25, time = this.time.now / 1000;
    this.aim(secs, true);
    this.hero.update({
      frame: `glide${Math.floor(time * 6) % 2}`, x: p.x + PLAYER.w / 2 + Math.sin(k * 7) * 16 * (1 - k), y: p.y + PLAYER.h - high, face: 1, tilt: Math.cos(k * 7) * 0.16 * (1 - k),
    }, secs, time, this.calm);
    if (this.pal.shown) this.pal.update(secs, time, this.calm, 1);
    this.draw(1, secs, true);
    if (this.wait > 0) return;
    this.mode = 'play';
    this.hero.kick(0.5);
    this.crouch = 0.16;
    this.fx.land(p.x + PLAYER.w / 2, p.y + PLAYER.h, 0.4, this.ground());
    this.host.audio.touch(this.ground(), 0.4);
  }

  private leave(secs: number): void {
    const reading = LEAVE - this.wait >= 1 && this.hung < 60 && this.host.captions.keeping;
    if (reading) { if (this.hung > 2.5 && this.hung - secs <= 2.5) this.host.skipHint(); this.hung += secs; } else this.wait -= secs;
    const h = this.hung, long = h > 0;
    this.free = long;
    const t = LEAVE - this.wait, swing = t + h, { player: p, balloon: b } = this.sim.state, time = this.time.now / 1000;
    const grab = ramp(t, 0, 0.35), up = Math.max(0, t - 0.4) ** 2 * 125, sway = Math.sin(swing * 3.4) * 10 * ramp(t, 0.4, 1);
    // While somebody is still talking he flies on, up over the fair and along it, swinging his legs.
    const rise = 265 * (1 - Math.exp(-h * 0.5)) + (this.calm ? 0 : Math.sin(h * 0.9) * 13 * ramp(h, 1, 3)), along = 105 * (h - (1 - Math.exp(-h * 0.8)) / 0.8);
    const hx = Phaser.Math.Linear(p.x + PLAYER.w / 2, b.x + 6, grab) + sway + along;
    const hy = Phaser.Math.Linear(p.y + PLAYER.h, Math.min(p.y + PLAYER.h, b.y + 74), grab) - up - rise;
    this.hero.update({ frame: h > 0.8 && !this.calm ? `hang${Math.floor(h * 1.7) % 2}` : 'hang', x: hx, y: hy, face: 1, tilt: Math.cos(swing * 3.4) * 0.12 * grab }, secs, time, this.calm);
    if (this.pal.shown) {
      this.pal.toward(hx - 30, hy + 30 * Math.min(1, up / 40), secs, 12);
      this.pal.update(secs, time, this.calm, 1, { x: hx - 5, y: hy - 18 });
    }
    this.aim(secs, false, { x: hx, y: hy - 40 });
    this.draw(1, secs, true);
    this.balloon.setVisible(true).setPosition(hx + 6, hy - 72).setAngle(Math.cos(swing * 3.4) * 7);
    this.glow.setPosition(hx + 6, hy - 72);
    if (!this.calm && Math.random() < secs * 14) this.fx.spark(hx, hy - 10, 1);
    if (this.host.chapterEnds) this.cover.setAlpha(ramp(t, 1.2, LEAVE - 0.1));
    else if (t > 1.45 && !this.curtainTo) { this.curtainTo = 1; this.host.audio.play('curtain'); }
    if (this.wait <= 0) this.host.advance();
  }

  // on the way out, while somebody is still talking
  get listening(): boolean { return this.mode === 'flying' || this.mode === 'leaving' && this.hung > 0 && this.host.captions.keeping; }
  private fly(): void { this.mode = 'leaving'; this.wait = LEAVE; this.hung = 0; this.host.teach(false); }

  nextLine(): void { if (this.mode === 'flying') this.flight!.next(); else this.host.captions.next(); }

  // Skipping a room is a flight through it, and what is said there is told on the way.
  skipRoom(): void {
    const { def } = this.sim, { captions, host } = { captions: this.host.captions, host: this.host };
    if (this.mode === 'leaving' || this.mode === 'flying') { if (this.mode === 'flying' || captions.keeping) this.nextLine(); return; }
    if (!ROOMS[host.save.room + 1]) { host.advance(); return; }
    if (this.mode === 'falling') host.retry();
    host.teach(false);
    host.hint('');
    if (captions.busy && !Object.values(def.opening ?? {}).some((id) => captions.saying(id as LineId))) captions.settle();
    this.stillFor = 0;
    if (def.endless) for (const line of [...Object.values(def.opening ?? {}), ...def.traps.flatMap((t) => t.actions).flatMap((a) => (a.do === 'say' || a.do === 'focus' ? [a.line] : []))]) if (KEEP.has(line)) host.tell(line as LineId, true);
    if (def.endless) { this.mode = 'play'; this.waitingForThem = true; return; }
    if (def.stillWater && !this.truth) { captions.settle(); this.toWater(() => this.lift()); return; }
    this.lift();
  }
  private lift(): void {
    this.host.audio.play('balloon');
    this.mode = 'flying';
    this.flight = new Flight(this);
    this.host.skipHint();
  }
  // from here on it is like any other way out
  private landed(): void {
    const { player: p, balloon: b } = this.sim.state;
    Object.assign(b, { x: p.x + PLAYER.w / 2 - 6, y: p.y + PLAYER.h - 74, tween: null });
    this.flight = null;
    this.fly();
  }
  // hanging from the balloon. coming: how far away it still is, before it has him
  carried(secs: number, at: { x: number; y: number; face: number; tilt: number; coming: number }, look: Point): void {
    const { x, y, face, tilt, coming } = at, time = this.time.now / 1000;
    this.hero.update({ frame: coming > 20 ? 'look' : this.calm ? 'hang' : `hang${Math.floor(time * 1.7) % 2}`, x, y, face, tilt }, secs, time, this.calm);
    if (this.pal.shown) { this.pal.toward(x - 30 * face, y + 30, secs, 12); this.pal.update(secs, time, this.calm, face, coming > 20 ? undefined : { x: x - 5 * face, y: y - 18 }); }
    this.aim(secs, false, look);
    this.remember();
    this.draw(1, secs, true);
    this.balloon.setVisible(true).setPosition(x + 6 - coming * 0.4, y - 72 - coming).setScale(1 / RES).setAlpha(1).setAngle(tilt * 50);
    this.glow.setVisible(true).setPosition(x + 6, y - 72);
    if (!this.calm && Math.random() < secs * 8) this.fx.spark(x, y - 10, 1);
  }
  giveWay(id: string): void {
    const b = this.sim.state.blocks.find((q) => q.id === id);
    if (!b || b.dropping) return;
    b.dropping = true;
    this.fx.crumble(b.x, b.y, b.w);
    this.host.audio.play('drop');
  }
  // nobody may miss what the water shows
  private toWater(done: () => void): void {
    const [from] = this.sim.def.stillWater!, p = this.sim.state.player, x = (from + 2) * TILE, foot = this.sim.state.blocks.find((b) => b.x <= x && b.x + b.w > x && b.w > 6 * TILE)!.y;
    this.mode = 'film';
    this.film = new Film(0.9, [{ at: 0.45, run: () => {
      Object.assign(p, { x, y: foot - PLAYER.h, vx: 0, vy: 0, grounded: true, gliding: false });
      this.sim.state.rescue = null;
      this.hero.settle(x + PLAYER.w / 2, foot);
      this.pal.place(x + PLAYER.w / 2 - BESIDE, foot);
      this.remember();
    } }], (t, secs) => {
      this.cover.setAlpha(ramp(t, 0, 0.4) * (1 - ramp(t, 0.5, 0.9)));
      this.aim(secs, t > 0.45);
      this.hero.update({ frame: 'idle', x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h, face: 1 }, secs, t, this.calm);
      this.pal.update(secs, t, this.calm, 1);
      this.draw(1, secs, true);
    }, () => { this.film = null; this.cover.setAlpha(0); reflection(this, done); });
  }

  // 1 lights a word up, -1 nearly puts it out
  shade(id: string, by: number): void {
    const i = this.sim.state.blocks.findIndex((b) => b.id === id), v = this.blockViews[i], from = Phaser.Display.Color.HexStringToColor(PALETTES[this.sim.def.chapter]!.trimA), warm = Phaser.Display.Color.HexStringToColor('#ffd98a');
    if (!v) return;
    v.setAlpha(by < 0 ? 1 + by * 0.88 : 1);
    const word = v.list[0] as Phaser.GameObjects.Text, k = Math.max(0, by), mix = (a: number, z: number) => Math.round(a + (z - a) * k).toString(16).padStart(2, '0');
    if (word.type === 'Text') { const c = `#${mix(from.red, warm.red)}${mix(from.green, warm.green)}${mix(from.blue, warm.blue)}`; if (word.style.color !== c) word.setColor(c); }
  }

  // He is standing on something that was said. There is time to read it: it lights up, shakes harder and harder,
  // and then the letters slip away from the side he came from
  private shout(secs: number, time: number, calm: boolean): void {
    for (const [id, word] of Object.entries(this.shouted)) {
      const b = this.sim.state.blocks.find((q) => q.id === id)!, due = this.sim.state.pending.find((q) => q.action.do === 'drop' && q.action.block === id);
      const k = b.dropping ? 1 : due ? Phaser.Math.Clamp(1 - ((due.at - this.sim.state.tick) * DT) / word.wait, 0, 1) : 0, n = word.chars.length;
      if (due && !word.lit && !calm) this.quake(160, 0.004);
      word.lit = due || b.dropping ? Math.min(1, word.lit + secs * 7) : 0;
      const mix = (from: number, to: number) => Math.round(from + (to - from) * word.lit), base = Phaser.Display.Color.HexStringToColor(PALETTES[this.sim.def.chapter]!.trimA), colour = Phaser.Display.Color.RGBToString(mix(base.red, 255), mix(base.green, 176), mix(base.blue, 150));
      word.chars.forEach(({ o, x }, i) => {
        if (o.style.color !== colour) o.setColor(colour);
        const slip = Phaser.Math.Clamp((k - 0.45 - (0.4 * i) / n) / 0.2, 0, 1), shake = calm || b.dropping ? 0 : k * k * 2.6, side = i % 2 ? 1 : -1;
        o.setPosition(x + Math.sin(time * 47 + i * 2.1) * shake, -8 + slip * slip * 9 + Math.cos(time * 53 + i * 1.7) * shake + (b.dropping && !calm ? (b.vy * b.vy * (0.2 + ((i * 7) % 5) * 0.12)) / 3400 : 0));
        o.setRotation(calm ? 0 : side * (slip * 0.16 + (b.dropping ? (b.vy / 900) * (0.5 + ((i * 3) % 4) * 0.3) : 0)));
        if (slip > 0 && slip < 0.25 && !calm && Math.random() < secs * 12) this.fx.chips(b.x + x, b.y + 30, 1);
      });
    }
  }

  private watchIdle(i: Input): void {
    this.stillFor = i.left || i.right || i.jump ? 0 : this.stillFor + DT;
    if (this.sim.def.quiet) return;
    if (this.stillFor > 9 && this.stillFor % 21 < 9.05 && this.stillFor % 21 >= 9 && !this.host.captions.busy) {
      this.host.captions.say(IDLE_LINES[this.idleCount++ % IDLE_LINES.length]!);
    }
  }

  // for what knocks him over
  private stifled = 0;
  stifle(by: number): void { this.stifled = by; }
  punch(by: number): void { this.punched = by; }
  quake(ms: number, by: number): void { if (this.host.save.settings.shake && !this.calm) this.cameras.main.shake(ms, by / 2 / this.sharp); }

  private react(e: SimEvent): void {
    const { audio, captions, save } = this.host, { player: p, blocks } = this.sim.state;
    const shake = (ms: number, by: number) => { if (save.settings.shake && !this.calm) this.cameras.main.shake(ms, by / 2 / this.sharp); }; // Phaser multiplies the shake by the zoom
    const x = p.x + PLAYER.w / 2, y = p.y + PLAYER.h, centre = (id: string) => { const b = blocks.find((q) => q.id === id)!; return b.x + b.w / 2; };
    let from = x;
    switch (e.type) {
      case 'wrap':
        this.view.x += e.by; this.prev.x += e.by; this.travel -= e.by;
        this.hero.settle(x, y);
        return;
      case 'tumble': shake(320, 0.01); this.host.buzz('tumble'); this.host.tumbled(); if (captions.offer(TUMBLE_LINES[this.tumbles % TUMBLE_LINES.length]!)) this.tumbles++; break;
      case 'caught': this.host.buzz('caught'); if (this.sim.def.companion) this.host.tell('home.caught'); this.fx.spark(x, y - 20, 8); break;
      case 'say': this.host.tell(e.line as LineId, e.wait); return;
      case 'hint': this.host.hint(e.text); return;
      case 'teach': this.host.teach(); return;
      // only once. After a fall it is just still warm
      case 'focus': if (this.host.told.has(e.line as LineId)) this.shade(e.block, 0.55); else held(this, e.block, e.line as LineId, () => { this.mode = 'play'; }); return;
      case 'sign': this.signs.get(e.sign)?.setText(e.text); return;
      case 'land': {
        this.landed_ = e.speed;
        if (e.speed < 90) return;
        const power = Phaser.Math.Clamp((e.speed - 250) / (MOVE.maxFall - 250), 0, 1);
        this.hero.kick(0.25 + power * 0.9);
        this.crouch = 0.05 + power * 0.22;
        const ground = this.ground();
        this.fx.land(x, y, power, ground);
        audio.touch(ground, Math.max(0.15, power), this.where(x));
        if (this.pal.shown && power > 0.4 && Math.abs(this.pal.x - x) < 200) this.pal.flinch();
        if (power > 0.55) { shake(170, 0.003 + power * 0.006); this.host.buzz('thud'); if (ground !== 'snow') audio.play('crash'); }
        return;
      }
      case 'jump': this.hero.kick(-0.5); this.fx.jump(x, y, groundOf(this.sim.def, this.stoodOn, x / TILE)); break;
      case 'glide': this.hero.kick(-0.45); this.fx.coat(x, y - 14); break;
      case 'drum': this.drums[this.sim.state.drums.findIndex((d) => d.block === e.block)]!.dip.v += 110 + Math.min(620, this.landed_) * 0.22; if (e.throws) return; this.fx.land(x, y, 0.3, 'drum'); break;
      case 'turn': return;
      // it simply is the other way out, until Wren helps him with it
      case 'coat': this.hero.inside = e.inside; if (this.sim.def.chapter < 5) return; this.hero.kick(0.5); if (!this.calm) this.fx.spark(x, y - 24, 5); break;
      case 'lantern': {
        const v = this.lanternViews[e.index]!;
        this.hero.kick(-0.7);
        this.fx.spark(v.x, v.y, 22);
        this.fx.ring(v.x, v.y, 0.6, 2.4);
        this.tweens.add({ targets: v, alpha: 0.25, scale: 0.75, duration: 260 });
        break;
      }
      case 'bench': {
        const g = this.benchGlows[e.index]!;
        this.fx.spark(g.x, g.y, 10);
        this.tweens.add({ targets: g, alpha: 1, duration: 700 });
        break;
      }
      case 'pop': {
        const v = this.decoyViews[e.index]!;
        this.hero.kick(-0.8);
        this.fx.ring(v.x, v.y, 0.7, 2.4);
        this.fx.confetti(v.x, v.y, 14);
        if (!this.popLine) { this.popLine = true; this.host.tell('ball.wrong', true); }
        break;
      }
      case 'slide': from = centre(e.block); break;
      case 'drop': { from = centre(e.block); const b = blocks.find((q) => q.id === e.block)!; this.fx.crumble(b.x, b.y, b.w); if (!this.calm) for (let q = 15; q < b.w; q += 30) this.fx.chips(b.x + q, b.y + 6, 3); shake(140, 0.004); if (Math.abs(b.x + b.w / 2 - x) < 480) this.host.buzz('crumble'); break; }
      case 'spring': this.host.buzz('spring'); this.hero.kick(-1); this.hero.whip(0, 5); { const d = this.sim.state.drums.findIndex((q) => q.block === e.block); if (d >= 0) this.drums[d]!.dip.v = -300; } this.fx.land(x, y, 0.5, groundOf(this.sim.def, e.block, x / TILE)); if (this.sim.def.drums?.some((d) => d.bell && d.block === e.block)) { audio.play('bell'); this.fx.spark(x, y - 262, 16); } break;
      case 'shove': { const b = blocks.filter((q) => q.ghost).sort((a, z) => Math.abs(a.x - p.x) - Math.abs(z.x - p.x))[0]; if (b) this.gloves.get(b.id)!.v += 7; this.hero.whip(-Math.sign(p.vx) * 6, 2); } shake(200, 0.009); this.host.buzz('shove'); this.hero.kick(0.8); this.fx.confetti(x, p.y, 24); this.fx.ring(x, p.y + 10, 0.8, 2.4); break;
      case 'done':
        if (this.sim.def.endless) { found(this, () => this.host.advance()); return; }
        if (!ROOMS[this.host.save.room + 1]) { this.host.advance(); return; }
        this.fx.confetti(this.sim.state.balloon.x + 13, this.sim.state.balloon.y + 10, 26);
        captions.settle();
        this.fly();
        break;
      case 'strike': if (e.look === 'dark') audio.play('wind'); else if (e.look === 'roller') { audio.play('crash'); shake(500, 0.006); } else if (e.look === 'nails') audio.play('land'); else audio.play('whoosh'); return;
      case 'struck': this.host.teach(false); this.knock = new Knock(this, e.look, e.index, this.seen[e.look] ?? 0); this.seen[e.look] = (this.seen[e.look] ?? 0) + 1; return;
      case 'fall': this.host.buzz('fall'); this.mode = 'falling'; this.wait = this.knock?.length ?? RESPAWN; this.stifled = 0; this.host.fell(this.sim.lanternFromFall(), this.sim.state.bench); break;
      default: break;
    }
    this.hear(e.type, from);
  }
  // everything is heard from where it is
  private where(x: number): Where { const off = x - this.view.x; return { pan: Phaser.Math.Clamp(off / 640, -0.8, 0.8), far: Phaser.Math.Clamp((Math.abs(off) - 480) / 520, 0, 1) }; }
  private hear(name: Sound, x: number): void { this.host.audio.play(name, this.where(x)); }
  private ground(): Ground { const p = this.sim.state.player; return groundOf(this.sim.def, p.on, (p.x + PLAYER.w / 2) / TILE); }
  private stoodOn: string | null = null;

  private remember(): void {
    const { player, balloon, blocks } = this.sim.state;
    this.prev = { x: player.x, y: player.y, bx: balloon.x, by: balloon.y, blocks: blocks.map((b) => ({ x: b.x, y: b.y })) };
  }

  get left() { return this.view.x - 480; }
  get top() { return this.view.y - 270; }
  aim(secs: number, snap = false, at?: Point): void {
    const p = this.sim.state.player, { cols, rows } = this.sim.room;
    const idle = this.mode === 'play' && (this.stillFor > 4 || (this.sim.def.endless && p.still > 60)) && !this.calm;
    if (this.mode !== 'film') this.view.zoom += ((idle ? 1.2 : 1) - this.view.zoom) * (1 - Math.exp(-secs * (idle ? 0.5 : 4)));
    const hw = 480 / this.view.zoom, hh = 270 / this.view.zoom;
    const to = at ?? { x: p.x + PLAYER.w / 2 + (snap ? 0 : p.facing * 50 + p.vx * 0.3), y: p.y - 20 + (snap ? 0 : Phaser.Math.Clamp(p.vy, 0, 500) * 0.22) };
    if (!at && this.sim.def.companion && this.sim.def.water) to.y += 95;
    const right = this.free ? Infinity : cols * TILE - hw, high = this.free ? -Infinity : hh;
    const x = Phaser.Math.Clamp(to.x, hw, right), y = Phaser.Math.Clamp(to.y, high, rows * TILE - hh);
    this.view.x = snap ? x : this.view.x + (x - this.view.x) * (1 - Math.exp(-secs * 3.8));
    this.view.y = snap ? y : this.view.y + (y - this.view.y) * (1 - Math.exp(-secs * 5));
    this.view.x = Phaser.Math.Clamp(this.view.x, hw, right);
    this.view.y = Phaser.Math.Clamp(this.view.y, high, rows * TILE - hh);
    this.cameras.main.setZoom(this.sharp * this.view.zoom).centerOn(this.view.x, this.view.y);
  }

  // k is how far we are between two ticks
  draw(k: number, secs: number, staged = false): void {
    const { player: p, balloon: b, blocks, status, used, tick } = this.sim.state;
    const mix = (a: number, z: number) => a + (z - a) * k;
    const time = this.time.now / 1000, calm = this.calm;
    if (!staged) {
      const x = mix(this.prev.x, p.x) + PLAYER.w / 2, y = mix(this.prev.y, p.y) + PLAYER.h;
      const look: HeroLook = { frame: 'idle', x, y, face: p.facing };
      const moving = Math.abs(p.vx) > 22;
      if (this.sim.def.quiet && this.stillFor > 3.5) look.face = -1;
      this.crouch = Math.max(0, this.crouch - secs);
      const rising = p.gliding && !!this.sim.def.winds?.some((w) => x > w.x * TILE && x < (w.x + w.w) * TILE && y > w.y * TILE && y < (w.y + w.h) * TILE), gust = this.sim.gustAt();
      this.airborne = p.grounded || p.gliding || p.vy < 0 ? 0 : this.airborne + secs;
      this.hero.wind.x = gust.on ? (this.sim.def.gust?.dir ?? -1) * 480 : 0;
      this.hero.wind.y = rising ? -760 : 0;
      if (this.wasOpen && !p.gliding && this.mode === 'play' && !p.grounded) { this.hero.kick(0.3); this.host.audio.play('fold'); }
      this.wasOpen = p.gliding;
      const skids = p.grounded && moving && p.vx * p.facing < 0, on = this.ground();
      if (skids && !this.wasSkidding && Math.abs(p.vx) > 110) { this.fx.skid(x, y, Math.sign(p.vx), on); this.hear('scrape', x); }
      this.wasSkidding = skids;
      if (!p.grounded) {
        look.frame = p.gliding ? `glide${Math.floor(time * (rising ? 13 : 7)) % 2}` : p.vy < 0 ? 'jump' : this.airborne > 0.5 && !calm ? `flail${Math.floor(time * 9) % 2}` : 'fall';
        look.tilt = p.lock > 0 ? time * 14 % (Math.PI * 2) : (p.vx / MOVE.speed) * (p.gliding ? 0.24 : 0.1);
      } else if (moving) {
        look.frame = p.vx * p.facing < 0 ? 'skid' : this.hero.runFrame();
        look.tilt = (p.vx / MOVE.speed) * 0.07;
        if (this.hero.steps !== this.stepped) { this.stepped = this.hero.steps; if (this.mode === 'play') this.host.audio.touch(on, 0, this.where(x)); }
        this.stepDust += Math.abs(p.vx) * secs;
        if (this.stepDust > 58) { this.stepDust = 0; this.fx.step(x - p.facing * 8, y, on); if (p.on === null) this.print(x - p.facing * 6, y); }
      } else if (this.crouch > 0) look.frame = 'crouch';
      else if (this.stillFor > 6) look.frame = 'sit';
      else if (this.stillFor > 2.5) look.frame = 'rest';
      else if (this.stillFor > 0.12 && !this.sim.state.rescue) {
        const edge = looksLikeEdge(this.sim.def, this.sim.room, blocks, p.on, x, p.y + PLAYER.h);
        // he catches himself, less and less
        if (edge) { const k = 1 - (this.stillFor - 0.12) / 2.4; look.frame = `teeter${calm ? 0 : Math.floor(time * 7) % 2}`; look.tilt = calm ? 0 : (edge * 0.05 + Math.sin(time * 11) * 0.09) * k; }
      }
      const c = this.carriedBy;
      look.x += c.x; look.y += c.y; look.tilt = (look.tilt ?? 0) + c.turn;
      const saved = this.sim.state.rescue;
      if (saved) { look.frame = 'hang'; look.tilt = calm ? 0 : Math.sin(saved.t * 0.13) * 0.16 * (1 - saved.t / saved.n); }
      this.hero.update(look, secs, time, calm);
      if (this.pal.shown && this.mode !== 'falling') {
        this.pal.follow(this.sim, secs);
        if (this.pal.landed) { this.fx.land(this.pal.x, this.pal.y, 0.12, groundOf(this.sim.def, this.pal.feet.on, this.pal.x / TILE)); }
        this.pal.leaning = !saved && !p.grounded && p.vy > 110 && y > this.pal.y + 6 && Math.abs(x - this.pal.x) < 280;
        const grip = saved && { x, y: y - 21, thrown: ramp(saved.t, 2, 11), pull: ramp(saved.t, 10, HANG) * (1 - ramp(saved.t, saved.n - 12, saved.n)) };
        this.pal.update(secs, time, calm, this.pal.leaning ? Math.sign(x - this.pal.x) || 1 : this.pal.feet.face, grip || undefined);
      } else if (this.pal.shown) { this.pal.leaning = true; this.pal.update(secs, time, calm, Math.sign(x - this.pal.x) || 1); }
    }
    if (this.mode === 'title') { this.balloon.setVisible(false); this.glow.setVisible(false); }
    else if (!(this.mode === 'film' && (this.stage.visible || !this.balloon.visible))) {
      const bx = mix(this.prev.bx, b.x) + 13, by = mix(this.prev.by, b.y) + 16 - this.balloonLift + (calm ? 0 : Math.sin(time * 2) * 3);
      // its string trails behind, and swings on when it stops. When he is close it leans to him a little
      const went = this.balloonWas && secs ? Phaser.Math.Clamp((bx - this.balloonWas) / secs, -900, 900) : 0, dx = p.x + PLAYER.w / 2 - bx, close = Math.max(0, 1 - Math.hypot(dx, p.y - by) / 190), gusty = this.gusty();
      this.balloonWas = bx;
      const hangs = this.balloonSway.run(went / 1100 - Math.sign(dx) * close * 0.16 - gusty * 0.3, secs) * (calm ? 0.2 : 1);
      this.balloon.setPosition(bx, by).setScale(1 / RES).setAlpha(1).setAngle((calm ? 0 : Math.sin(time * 1.3) * 3) + Phaser.Math.Clamp(hangs, -0.8, 0.8) * 57).setVisible(status !== 'done');
      this.glow.setPosition(bx, by).setAlpha(1).setVisible(!this.sim.def.quiet);
      if (this.sim.def.endless) this.balloon.setVisible(false);
      if (b.tween && !calm && Math.random() < secs * 30) this.fx.spark(bx, by + 24, 1);
    }
    this.passing(secs);
    this.ridden(secs, time, calm);
    this.hazards.draw(this.sim, k, secs, time, calm);
    this.shout(secs, time, calm);
    blocks.forEach((s: Block, i) => {
      const was = this.prev.blocks[i] ?? s, v = this.blockViews[i]!;
      const jumped = Math.abs(was.x - s.x) > TILE;
      const give = this.settle(s, secs, v.alpha);
      v.setPosition((jumped ? s.x : mix(was.x, s.x)) + (give?.x ?? 0), mix(was.y, s.y) + (give?.y ?? 0)).setVisible(s.visible);
      const glove = this.gloves.get(s.id)?.run(0, secs);
      if (glove !== undefined) (v.list[0] as Phaser.GameObjects.Image).setScale((1 - glove * (calm ? 0.3 : 1)) / RES, (1 + glove * 0.6 * (calm ? 0.3 : 1)) / RES);
      const def = this.sim.def;
      // ground that goes takes a while to work out which way
      if (s.dropping && !calm) v.setRotation((i % 2 ? -1 : 1) * Math.min(0.24, s.vy / 3400));
      else if (!def.looks?.[s.id]) v.setRotation(0);
      const belt = def.belts?.find((q) => q.blocks.includes(s.id));
      if (belt) v.setAlpha(Phaser.Math.Clamp(Math.min(s.x - belt.from * TILE, belt.to * TILE - s.x) / 26, 0, 1));
      const blink = def.blinks && !s.dropping && this.mode !== 'film' ? this.sim.blinkAt(s.id) : null;
      if (blink) v.setVisible(true).setAlpha(!blink.on ? 0.13 : blink.left < 34 ? (calm ? 0.55 : blink.left % 10 < 5 ? 0.45 : 0.9) : 1);
      if (def.unseen?.includes(s.id)) {
        const seen = p.on === s.id || this.sim.lanterns.some((l) => Math.hypot(l.x - s.x - s.w / 2, l.y - s.y) < 130);
        this.known[i] = Math.max(0, Math.min(1, this.known[i]! + (seen ? secs * 6 : -secs * 0.5)));
        v.setAlpha(this.known[i]!);
      }
      if (jumped) this.rides.get(s.id)?.forget();
      this.mirrors[i]?.setPosition(v.x, 2 * (def.water ?? 0) * TILE - v.y).setAlpha(0.6 * (def.looks?.[s.id] ? v.alpha : 1));
      if (s.dropping && this.water) {
        // whatever falls in makes a splash of its own size
        const line = this.water.y, foot = (q: Point) => q.y + (q.y > line - s.h ? 0 : s.h);
        if (foot(was) < line && foot(s) >= line) { this.water.splash(s.x + s.w / 2, Math.min(1, 0.45 + s.w / 300), 0, s.w / 2); if (Math.abs(s.x - this.view.x) < 620) this.hear('splash', s.x + s.w / 2); }
      }
      // once it sinks there is nothing left to reflect, or the reflection would come up out of the water
      if (s.dropping && s.y + s.h > (def.water ?? 0) * TILE) this.mirrors[i]?.setVisible(false);
    });
    this.sim.state.drums.forEach((d, i) => {
      const v = this.drums[i]!;
      // never seen to change
      if (v.shown !== d.skin) { v.shown = d.skin; v.img.setTexture(`drum.${d.skin}`); }
      const dip = v.dip.run(0, secs) * (calm ? 0.35 : 1);
      // a worn drum that is about to throw cannot keep still
      const eager = d.skin === 'blank' && d.throws && !this.sim.def.drums![i]!.label;
      const high = Math.min(1.35, 1 - dip / 30) * (eager ? (calm ? 1.12 : 1.03 + Math.sin(time * 41) * 0.03) : 1);
      v.img.setX(45 + (eager && !calm ? Math.sin(time * 53) * 0.8 : 0)).setScale(1 / RES, Math.max(0.03, high) / RES);
    });
    for (const w of this.wheels) w.draw(w.g, this.sim.state.tick);
    for (const pic of this.pictures) {
      const near = Math.abs(p.x + PLAYER.w / 2 - pic.x) < (this.mode === 'flying' ? 190 : 85) && Math.abs(p.y + PLAYER.h - pic.y) < (this.mode === 'flying' ? 160 : 90);
      pic.near += ((near ? 1 : 0) - pic.near) * (1 - Math.exp(-secs * 5));
      const size = 0.62 + pic.near * 0.58, turn = (calm ? 0 : Math.sin(time * 0.9 + pic.x) * 0.02 * (1 - pic.near * 0.7)) + pic.sway.update(secs, pic.x, pic.y - 40, this.passer, this.gusty(), calm) * 0.3;
      pic.img.setScale(size / RES).setRotation(turn);
      if (pic.img.texture.key === 'drawing.torn') this.torn?.update(secs, pic.img.x, pic.img.y, size, turn, pic.near, calm);
    }
    this.lanternViews.forEach((v, i) => {
      const l = this.sim.lanterns[i]!;
      v.y = l.y + (calm ? 0 : Math.sin(time * 1.8 + i * 2) * 3);
      v.setRotation(this.lanternSways[i]!.update(secs, l.x, l.y, this.passer, this.gusty(), calm) + (used[i] || calm ? 0 : Math.sin(time * 1.2 + i) * 0.05));
    });
    for (const h of this.danglers) {
      if (Math.abs(h.x - this.view.x) > 640) continue;
      const by = h.sway.update(secs, h.x, h.y, this.passer, this.gusty(), calm) * h.loose;
      h.o.setRotation(h.turn + by);
      h.glow?.setPosition(h.x + by * 14, h.o.y - 1);
    }
    this.decoyViews.forEach((v, i) => {
      const gone = this.sim.state.popped[i]! > tick, size = v.scaleX * RES;
      v.setScale((gone ? 0 : Math.min(0.94, size + secs * 4)) / RES).setAngle(calm ? 0 : Math.sin(time * 1.3 + i) * 5);
    });
    if (this.mode === 'film' && !this.balloon.visible) this.glow.setVisible(false);
    if (this.ripples) this.drawWater(time, secs);
    const { left, top } = this;
    const { hours } = this.sim.def;
    const screen = Math.floor(this.view.x / TILE / 32);
    this.spread.forEach((all, i) => { const near = Math.abs(i - screen) < 2; if (all[0]!.visible !== near) for (const o of all) o.setVisible(near); });
    if (hours) this.backdrop.night = along(hours, this.view.x / TILE);
    this.cull(left, top);
    this.backdrop.update(time, secs, left + this.travel, top, this.sim.room.rows * TILE - 540, calm, left);
    this.drawWeather(time, secs);
    const { climb, chapter } = this.sim.def;
    if (this.mode === 'play') this.host.audio.climb(climb ? Phaser.Math.Clamp(1.1 - (p.y / (this.sim.room.rows * TILE)) * 1.1, 0, 1) : chapter === 3 ? 0.4 : 1);
    if (this.mode === 'play' || this.staged) this.fx.drift(secs, left, top);
    this.paper.setPosition(left - 20, top - 20).setTilePosition(left * RES, top * RES);
    this.cover.setPosition(left - 20, top - 20);
    this.curtain.setVisible(this.curtainAt > 0.001).setPosition(left, top - 600 * (1 - this.curtainAt * this.curtainAt * (3 - 2 * this.curtainAt)));
  }

  // Phaser draws the whole room, seen or not. On phones it draws one texture at a time, so every part of every duck is a
  // call of its own, and a room full of them is too slow. Uses the camera filter, because who is visible is decided elsewhere
  private cull(left: number, top: number): void {
    // a film can look at it from anywhere, and a camera that turns sees other corners
    const { id } = this.cameras.main, all = this.mode === 'film' || (!!this.sim.def.stillWater && this.awaited);
    const hide = (o: Phaser.GameObjects.GameObject, x: number, y: number, reach: number) => { o.cameraFilter = !all && (Math.abs(x - left - 480) > 480 + reach || Math.abs(y - top - 270) > 270 + reach) ? id : 0; };
    for (const o of this.world) if (o instanceof Phaser.GameObjects.Image && o.scrollFactorX === 1 && o.scrollFactorY === 1) hide(o, o.x, o.y, Math.abs(o.displayWidth) + Math.abs(o.displayHeight) + 40);
    this.sim.state.blocks.forEach((b, i) => { for (const v of [this.blockViews[i], this.mirrors[i]]) if (v) hide(v, v.x + b.w / 2, v.y, b.w / 2 + b.h + 260); });
  }

  private settled(x: number): number { return snowAt(this.sim.def, x); }
  // -1 to 1, the way the wind blows
  private gusty(): number { const g = this.sim.gustAt(), dir = this.sim.def.gust?.dir ?? -1; return this.mode === 'film' ? 0 : g.on ? dir : g.left < 28 ? dir * 0.3 : 0; }
  // where he is drawn, whoever moves him
  private passing(secs: number): void {
    const { img } = this.hero, q = this.passer, x = img.x, y = img.y - 24, far = Math.hypot(x - q.x, y - q.y) > 60 || !secs || !img.visible;
    this.passer = { x, y, vx: far ? 0 : (x - q.x) / secs, vy: far ? 0 : (y - q.y) / secs };
  }
  // A floor that a trap has moved comes to rest with some weight. Nothing shows before it sets off, or it would be a warning
  private settle(b: Block, secs: number, alpha: number): Point | null {
    if (b.tween) { this.moving.set(b.id, { x: Math.sign(b.tween.x1 - b.tween.x0), y: Math.sign(b.tween.y1 - b.tween.y0) }); return null; }
    const way = this.moving.get(b.id);
    if (way) {
      this.moving.delete(b.id);
      if (b.ghost || b.dropping || !b.visible || alpha < 0.5) return null;
      const s = { x: new Spring(420, 17), y: new Spring(420, 17) };
      s.x.v = way.x * 75; s.y.v = way.y * 75;
      this.settling.set(b.id, s);
      if (Math.abs(b.x + b.w / 2 - this.view.x) < 620) { this.fx.crumble(b.x, way.y > 0 ? b.y + b.h : b.y, b.w); this.hear('settle', b.x + b.w / 2); }
    }
    const s = this.settling.get(b.id);
    if (!s) return null;
    const small = this.calm ? 0.25 : 1, at = { x: s.x.run(0, secs) * small, y: s.y.run(0, secs) * small };
    if (b.dropping || Math.abs(s.x.at) + Math.abs(s.y.at) + (Math.abs(s.x.v) + Math.abs(s.y.v)) / 20 < 0.05) this.settling.delete(b.id);
    return at;
  }
  // one line of footprints, his
  private print(x: number, y: number): void {
    if (this.spread.length === 0 || !this.settled(x / TILE)) return;
    const o = this.prints.length < 60 ? this.add.ellipse(0, 0, 9, 3.6, 0x66758f) : this.prints.shift()!;
    if (!this.world.includes(o)) this.world.push(o);
    this.prints.push(o.setPosition(x, y + 3).setDepth(3.1));
    this.prints.forEach((q, i) => q.setAlpha(0.9 * Math.min(1, (i + 61 - this.prints.length) / 25)));
  }

  private drawWeather(time: number, secs: number): void {
    const { def, lanterns } = this.sim, { left, top } = this, gust = this.sim.gustAt();
    const live = this.mode === 'play' || this.mode === 'falling';
    if (live && gust.on !== this.windy) { this.windy = gust.on; if (gust.on) this.host.audio.play('wind'); this.host.audio.gust(gust.on ? 1 : 0); }
    this.weather.update(secs, time, left, top, def.snowfall ? Phaser.Math.Clamp((this.view.x / TILE - def.snowfall[0]) / (def.snowfall[1] - def.snowfall[0]), 0, 1) : def.snow || def.gust ? 1 : 0, !live ? 0 : Math.max(def.chapter === 4 ? this.hazards.gone * 0.9 : 0, gust.on ? 1 : gust.left < 28 ? 0.3 : 0), def.gust?.dir ?? -1, this.calm);
    this.fogAt = def.fog ? Math.min(1, this.fogAt + secs / 1.6) : 0;
    const { img } = this.hero, { gone } = this.hazards, white = def.chapter === 4;
    const r = this.knock?.hole ?? (def.fog ?? 30) * TILE * 1.25 * (1 - gone);
    if (gone > 0.01) {
      // only the lamps are left
      const lamps = [...lanterns, ...(def.benches ?? []).map((b) => ({ x: (b.x + 0.5) * TILE, y: b.y * TILE }))];
      this.weather.fog(Math.max(this.fogAt * 0.9, gone * 0.97), white ? '#dfe1e6' : '#07060f', left, top, [{ x: img.x, y: img.y - 24, r }, ...lamps.map((l) => ({ x: l.x, y: l.y, r: 125 }))]);
      return;
    }
    this.weather.fog(this.fogAt * (def.endless ? 0.985 : 0.9), def.endless ? '#23252c' : '#4a4c54', left, top, !def.fog ? [] : [
      { x: img.x, y: img.y - 24, r }, ...lanterns.map((l) => ({ x: l.x, y: l.y, r: 150 })),
      ...(def.benches ?? []).map((b, i) => ({ x: (b.x + 0.5) * TILE, y: b.y * TILE, r: i <= this.sim.state.bench ? 150 : 60 })),
      ...(def.endless ? [] : [{ x: this.balloon.x, y: this.balloon.y, r: 100 }]),
      ...(this.pal.shown ? [{ ...this.pal.light, r: this.palLight }] : []),
    ]);
  }

  // Standing or walking together, the two in the water hold hands and move as one: the child is one arm away from him,
  // on the side Wren is on. When he jumps, or Wren is somewhere else, the child stays with Wren until he is back.
  private drawTruth(y: number, secs: number): void {
    const { img } = this.hero, { pal } = this, on = this.truth > 0, size = BESIDE / PAIR.apart, apart = img.x - pal.x, p = this.sim.state.player;
    const playing = this.mode === 'play', together = !playing || (p.grounded && !this.sim.state.rescue && !pal.feet.hop && Math.abs(img.y - pal.y) < 8 && Math.abs(apart) < 110);
    if (Math.abs(apart) > 12) this.handSide = apart > 0 ? 1 : -1;
    // changing sides, the child swings round him
    const snap = this.truth < 0.05 || this.calm;
    this.handTurn = snap || !together ? this.handSide : this.handTurn + (this.handSide - this.handTurn) * (1 - Math.exp(-secs * 14));
    this.holding = !together ? 0 : snap ? 1 : Math.min(1, this.holding + secs * 7);
    const held = this.holding >= 1, turn = Math.abs(this.handTurn) < 0.35 ? 0.35 * this.handSide : this.handTurn, face = Math.sign(turn);
    const running = playing && Math.abs(p.vx) > 22, leads = p.vx * face > 0 ? 'old' : 'kid';
    const step = (x: number) => Math.floor(((x / 6) % WALK_FRAMES + WALK_FRAMES) % WALK_FRAMES);
    const show = (o: Phaser.GameObjects.Image, who: 'old' | 'kid', frame: string, x: number, foot: number, flip: number) =>
      o.setVisible(on).setTexture(`true.${who}${frame}`).setOrigin(PAIR[who] / PAIR.w, PAIR.foot / PAIR.h).setPosition(x, 2 * y - foot).setScale((flip * size) / RES, -size / RES).setAlpha(foot < y ? this.truth : 0);
    let kidX = pal.x;
    if (held) {
      const frame = (who: 'old' | 'kid') => (running ? `.${who === leads ? 'ahead' : 'walk'}${step(face * img.x)}` : this.kidHop >= 1 ? `.hop${Math.min(HOPS, Math.floor(this.kidHop))}` : '');
      kidX = img.x - turn * BESIDE;
      show(this.mirrorOld, 'old', frame('old'), img.x, img.y, turn);
      show(this.mirrorKid, 'kid', frame('kid'), kidX, img.y, turn);
    } else {
      const { hop, face: look } = pal.feet, walking = pal.frame.startsWith('walk') && !hop, k = this.holding;
      kidX += (img.x - turn * BESIDE - pal.x) * k;
      show(this.mirrorOld, 'old', !p.grounded ? '.fly' : running ? `.free${step(p.facing * img.x)}` : '.free', img.x, img.y, p.facing);
      show(this.mirrorKid, 'kid', hop ? '.free2' : walking ? `.free${step(look * kidX)}` : '.free', kidX, pal.y + (img.y - pal.y) * k, look);
    }
    this.mirrorLight.setVisible(on).setPosition((img.x + kidX) / 2, 2 * y - Math.max(img.y, pal.y) + 48).setScale(3.4 / RES, 2.6 / RES).setAlpha(this.truth * 0.9);
  }

  // He has got on something, or off it. Only for show
  private mount(): void {
    const { player: p, blocks } = this.sim.state, { audio } = this.host, now = p.grounded && p.on && this.rides.has(p.on) ? p.on : null;
    const middle = (id: string) => { const b = blocks.find((q) => q.id === id)!; return b.x + b.w / 2; }, x = p.x + PLAYER.w / 2;
    if (now === this.on) { if (now) this.rides.get(now)!.stay(x - middle(now)); return; }
    if (this.on) {
      const ride = this.rides.get(this.on)!, mid = middle(this.on), jumped = p.vy < -60;
      ride.leave(x - mid, p.vx, jumped);
      if (jumped) this.stir(this.on, 0.28);
      if (ride.look === 'duck' && jumped) audio.play('flap'); else if (ride.look === 'horse' && jumped) audio.play('clop'); else if (jumped) audio.play('creak');
    }
    this.on = now;
    if (!now) return;
    const ride = this.rides.get(now)!, mid = middle(now), hard = ride.land(this.landed_, x - mid, p.vx);
    this.stir(now, 0.25 + 0.75 * hard);
    if (ride.look === 'duck') { audio.play('quack'); if (hard > 0.4) { audio.play('flap'); this.fx.feathers(mid - 6, p.y + PLAYER.h, Math.round(2 + hard * 5)); } }
    else if (ride.look === 'horse') { audio.play('clop'); this.fx.spark(mid, p.y + PLAYER.h + 4, Math.round(3 + hard * 5)); }
    else audio.play('creak');
  }
  private landed_ = 0;
  // does it lie in the water?
  private afloat(b: Block): boolean { return !!this.water && this.sim.def.looks?.[b.id] === 'duck' && Math.abs(b.y + 34 - this.water.y) < 26; }
  private stir(id: string, power: number): void {
    const b = this.sim.state.blocks.find((q) => q.id === id)!;
    if (!this.water || !this.afloat(b)) return;
    this.water.slosh(b.x + b.w / 2, this.rides.get(id)!.half, power);
    this.host.audio.play('plop');
  }
  private ridden(secs: number, time: number, calm: boolean): void {
    const { blocks, player: p } = this.sim.state, { hero, pal } = this, { feet } = pal, wrens = pal.shown && feet.on && !feet.hop && this.rides.has(feet.on) ? feet.on : null;
    const mid = (id: string) => { const b = blocks.find((q) => q.id === id)!; return b.x + b.w / 2; };
    if (wrens !== this.palOn && this.mode === 'play') {
      if (this.palOn) this.rides.get(this.palOn)!.leave(pal.x - mid(this.palOn), 0, false);
      if (wrens) { this.rides.get(wrens)!.land(300, pal.x - mid(wrens), 0, 0.7); this.stir(wrens, 0.3); }
      this.palOn = wrens;
    }
    for (const b of blocks) { const ride = this.rides.get(b.id); if (ride && Math.abs(b.x - this.view.x) < 760) ride.update(secs, time, calm, { x: hero.img.x - b.x - b.w / 2, y: hero.img.y - 24 - b.y }); }
    const under = this.on ? this.rides.get(this.on)! : null, c = this.carriedBy, fade = Math.exp(-secs * 13), off = under ? p.x + PLAYER.w / 2 - mid(this.on!) : 0;
    // a drum's skin or a floor that has just stopped carries whoever stands on it, too
    const held = (id: string | null) => {
      if (id === null) return null;
      const d = this.sim.state.drums.findIndex((q) => q.block === id), f = this.settling.get(id), small = calm ? 0.3 : 1;
      return d >= 0 ? { x: 0, y: this.drums[d]!.dip.at * small } : f ? { x: f.x.at * small, y: f.y.at * small } : null;
    };
    const skin = p.grounded ? held(p.on) : null, theirs = pal.shown && !feet.hop ? held(feet.on) : null;
    Object.assign(c, skin ? { ...skin, turn: 0 } : under ? { x: under.x, y: under.y + off * Math.sin(under.turn), turn: under.turn * 0.8 } : { x: c.x * fade, y: c.y * fade, turn: c.turn * fade });
    const hers = wrens ? this.rides.get(wrens)! : null, r = pal.ride;
    Object.assign(r, theirs ?? (hers ? { x: hers.x, y: hers.y + (pal.x - mid(wrens!)) * Math.sin(hers.turn) } : { x: r.x * fade, y: r.y * fade }));
  }

  private drawWater(time: number, secs: number): void {
    const y = this.sim.def.water! * TILE, { img } = this.hero, calm = this.calm;
    const wobble = calm ? 0 : Math.sin(time * 3) * 0.02;
    this.mirrorHero.setTexture(img.texture.key).setPosition(img.x, 2 * y - img.y).setScale(img.scaleX * 0.98, -img.scaleY * (1.28 + wobble)).setRotation(-img.rotation).setAlpha(img.y < y ? 0.62 : 0).setVisible(img.visible);
    if (this.sim.def.companion) {
      this.mirrorHero.setOrigin(0.5, 58 / 62).setScale(img.scaleX, -img.scaleY).setAlpha(img.y < y ? 0.62 * (1 - this.truth) : 0);
      this.mirrorPal.setTexture(`tall.${this.pal.frame}`).setOrigin(0.5, TALL.foot / TALL.h).setPosition(this.pal.x, 2 * y - this.pal.y).setScale(this.pal.img.scaleX, -this.pal.img.scaleY).setAlpha(this.pal.y < y ? 0.62 * (1 - this.truth) : 0).setVisible(this.pal.shown);
      this.drawTruth(y, secs);
    } else this.mirrorHero.setOrigin(0.5, 58 / 62);
    // the reflections ride on the waves as well
    this.mirrorHero.y += this.water!.level(img.x) * 0.6;
    this.mirrorBalloon.setPosition(this.balloon.x, 2 * y - this.balloon.y).setScale(1 / RES, -1 / RES).setAlpha(0.55).setVisible(this.balloon.visible && this.balloon.y < y);
    const g = this.ripples!.clear();
    for (let i = 0; i < 26; i++) {
      const row = i % 7, w = 26 + ((i * 37) % 50), drift = calm ? 0 : time * (6 + row * 2);
      const x = this.left + ((((i * 167 + drift) % 1080) + 1080) % 1080) - 60;
      g.lineStyle(1.4, 0xfff1d6, (0.05 + 0.09 * Math.abs(Math.sin(time * 0.8 + i))) * (1 - 0.8 * this.still)).lineBetween(x, y + 9 + row * 17, x + w, y + 9 + row * 17);
    }
    const p = this.sim.state.player, water = this.water!, px = p.x + PLAYER.w / 2, foot = p.y + PLAYER.h, dry = foot < y + 6, live = this.mode === 'play' || this.mode === 'falling';
    if (this.wasDry && !dry && this.mode === 'play') {
      water.splash(px, Math.min(1, 0.4 + p.vy / 900), p.vx);
      this.host.audio.play('splash'); this.host.buzz('spring'); this.quake(110, 0.004);
    }
    // going down: he turns dim and blue, and leaves bubbles
    const deep = live && !this.knock ? Math.max(0, Math.min(1, (foot - y - 8) / 60)) : 0;
    img.setTint(deep ? Phaser.Display.Color.GetColor(255 - 150 * deep, 255 - 130 * deep, 255 - 45 * deep) : 0xffffff);
    if (deep) { img.setAlpha(1 - 0.72 * deep); if (this.mode === 'play' && (this.bubbling -= secs) < 0) { this.bubbling = 0.045; water.gulp(px, 1, 7, p.y); } }
    // close above it with his coat open: the air draws a line in the water
    if (this.mode === 'play' && p.gliding && dry && y - foot < 46 && Math.abs(p.vx) > 40 && (this.bubbling -= secs) < 0) { this.bubbling = 0.05; water.spray(px, Math.sign(p.vx)); }
    const floats = this.sim.state.blocks.flatMap((b, i) => {
      if (!this.afloat(b) || Math.abs(b.x - this.view.x) > 640) return [];
      const v = this.blockViews[i]!, ride = this.rides.get(b.id)!, moved = b.x - (this.prev.blocks[i]?.x ?? b.x);
      // a wave runs ahead of it, and now and then a drop falls from its tail
      if (Math.abs(moved) > 0.2 && Math.abs(moved) < 6) water.push(b.x + b.w / 2 + Math.sign(moved) * ride.half, -0.1, 14);
      return [{ x: v.x + b.w / 2, half: ride.half, alpha: v.alpha }];
    });
    water.update(secs, time, this.left, this.still, floats);
    this.wasDry = dry;
  }
}
