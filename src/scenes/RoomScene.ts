import Phaser from 'phaser';
import { dropTextures, HOPS, LITE, makeTextures, PAIR, PAPER, RES, seeded, TALL, WALK_FRAMES } from '../art/textures.ts';
import { ODDITIES } from '../content/oddities.ts';
import { FALL_LINES, IDLE_LINES, LATE_FALL_LINES, TUMBLE_LINES, type LineId } from '../content/story.ts';
import { ROOMS } from '../content/rooms/index.ts';
import { Pace } from '../core/pace.ts';
import { TILE } from '../core/room.ts';
import { DT, HANG, MOVE, PLAYER, Sim, type Block, type SimEvent } from '../core/sim.ts';
import type { Input, Point, RoomDef } from '../core/types.ts';
import { PALETTES } from '../art/palettes.ts';
import type { Game } from '../game.ts';
import { Backdrop } from './Backdrop.ts';
import { BESIDE, Companion } from './Companion.ts';
import { Effects } from './Effects.ts';
import { type Film, ramp } from './Film.ts';
import { Hero, type HeroLook } from './Hero.ts';
import { Tunnel } from './Tunnel.ts';
import { build } from '../core/room.ts';
import { ending, found } from './Ending.ts';
import { interlude } from './Interlude.ts';
import { bothOverStillWater, reachesStillWater, reflection } from './Reflection.ts';
import { foreword, intro } from './Intro.ts';
import { Weather } from './Weather.ts';

/** The scenery behind the title. Nobody is in it. */
const TITLE: Omit<RoomDef, 'chapter'> = { id: 'title', map: build(64, 18, [[2, 13, 1, 'P'], [0, 14, 64, '#', 4], [62, 13, 1, 'B']]), traps: [] };
export type Mode = 'title' | 'film' | 'arrive' | 'play' | 'falling' | 'leaving';
const RESPAWN = 0.34;
const ARRIVE = 1.5;
const LEAVE = 2.3;
/** Where a ride's picture sits, relative to the block the player stands on. */
const RIDE = { horse: [20, 80], boat: [10, 150], gondola: [10, 150], duck: [20, 26] } as const;
/** Reads a value from `[place, value]` pairs, blending between neighbours. */
const along = (list: [number, number][], at: number) => {
  const i = list.findIndex(([x]) => x > at);
  if (i < 1) return (i ? list.at(-1)! : list[0]!)[1];
  const [x0, a] = list[i - 1]!, [x1, b] = list[i]!;
  return a + ((b - a) * (at - x0)) / (x1 - x0);
};
const NO_INPUT: Input = { left: false, right: false, jump: false };

/** Draws the simulation and plays the scenes between rooms. All rules live in core/sim.ts. */
export class RoomScene extends Phaser.Scene {
  host: Game;
  sim!: Sim;
  mode: Mode = 'title';
  /** Test hook: these inputs are used in place of the player's. */
  script: Input[] | null = null;
  /** Test hook: how many times faster than normal to play. The rules still run tick by tick. */
  haste = 1;
  film: Film | null = null;
  pal!: Companion;
  /** How far the companion's lantern pushes back the fog. */
  palLight = 150;
  private weather!: Weather;
  private fogAt = 0;
  /** How far an endless place has been walked, so the scenery never jumps. */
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
  /** Centre of the view in world pixels, and how close it is. */
  view = { x: 480, y: 270, zoom: 1 };
  world: Phaser.GameObjects.GameObject[] = [];
  private blockViews: Phaser.GameObjects.Container[] = [];
  private lanternViews: Phaser.GameObjects.Container[] = [];
  benchGlows: Phaser.GameObjects.Image[] = [];
  private pictures: { img: Phaser.GameObjects.Image; x: number; y: number; near: number }[] = [];
  field!: Phaser.GameObjects.Image;
  /** Lamplight behind the drawing in the intro. */
  paperGlow!: Phaser.GameObjects.Image;
  private decoyViews: Phaser.GameObjects.Image[] = [];
  private mirrors: (Phaser.GameObjects.Container | null)[] = [];
  private mirrorHero!: Phaser.GameObjects.Image;
  private mirrorBalloon!: Phaser.GameObjects.Image;
  private ripples: Phaser.GameObjects.Graphics | null = null;
  /** How visible each unseen block is, from 0 to 1. */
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
  /** 0 open, 1 closed. */
  private curtainAt = 0;
  private curtainTo = 0;
  private balloonLift = 0;
  /** How long he has waited on the balloon's string for a line to end. */
  private hung = 0;
  /** In still water: how smooth it is, how much of the truth it shows, and which frame of a hop the child is in. */
  still = 0;
  truth = 0;
  kidHop = 0;
  /** He has come to the still water. The controls rest until the two of them stand there together. */
  private awaited = false;
  private mirrorOld!: Phaser.GameObjects.Image;
  private mirrorKid!: Phaser.GameObjects.Image;
  private mirrorLight!: Phaser.GameObjects.Image;
  private tunnel: Tunnel | null = null;
  /** A room has been built but not drawn yet. */
  private fresh = false;
  private titleAt = 0;
  /** How finely the picture is drawn. It starts at RES and comes down on a slow machine. */
  sharp = RES;
  private last = 0;
  // Pictures and tests in a browser that is being driven should not change by themselves, unless `?pace` asks for it.
  private pace = new Pace(LITE || RES < 2 || (import.meta.env.DEV && navigator.webdriver && !new URLSearchParams(location.search).has('pace')) ? [RES] : [2, 1.5, 1]);
  /** True on the hill and the road, where there is no balloon to catch. */
  staged = false;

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

  /** Builds a room and stands the player at its start. */
  load_(def: RoomDef, attempt: number, lanterns: Point[] = [], bench = -1, blend?: { to: number; from: number; until: number }): void {
    for (const o of this.world) o.destroy();
    this.world = [];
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
    const sim = (this.sim = new Sim(def, attempt, { lanterns, bench, net: this.host.save.settings.net }));
    if (blend) makeTextures(this, blend.to);
    const here = `ch${def.chapter}`, mixing = seeded(41);
    /** On the road between chapters, the new ground takes over tile by tile. */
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
    solid.forEach((row, y) => row.forEach((s, x) => { if (s) keep(tile(x, y).setDepth(1)); }));
    // Snow settles on everything that is really there, seen or not.
    const cap = (x: number, y: number) => keep(this.add.image(x * TILE, y * TILE - 5, 'cap').setOrigin(0).setScale(1 / RES).setDepth(3));
    if (def.snow) {
      solid.forEach((row, y) => row.forEach((s, x) => { if (s && !filled(x, y - 1)) cap(x, y); }));
      for (const b of blocks) if (def.unseen?.includes(b.id)) for (let x = b.x; x < b.x + b.w; x++) cap(x, b.y);
    }
    // One more tile past each side, so a camera shake never shows where the ground ends.
    solid.forEach((row, y) => {
      for (const [x, past] of [[0, -1], [cols - 1, cols]] as const) {
        if (row[x]) keep(this.add.image(past * TILE, y * TILE, filled(x, y - 1) ? `${paint[x]}.fill` : `${paint[x]}.top${Math.abs(past) % 2}`).setOrigin(0).setScale(1 / RES).setDepth(1));
      }
    });

    const face = (b: Block) => {
      const shape = blocks.find((s) => s.id === b.id), look = def.looks?.[b.id];
      const view = keep(this.add.container(b.x, b.y).setDepth(b.ghost ? 12 : 2));
      if (look) {
        const [ox, oy] = RIDE[look], back = def.belts?.some((q) => q.speed < 0 && q.blocks.includes(b.id));
        view.add(this.add.image(-ox, -oy, look).setOrigin(0).setScale(1 / RES).setFlipX(!!back));
      } else if (def.words?.[b.id]) {
        // The words themselves are the floor.
        const t = this.add.text(b.w / 2, -8, def.words[b.id]!, { fontFamily: 'Rye, Georgia, serif', fontSize: '40px', color: def.chapter === 5 ? '#8a2f3c' : PALETTES[def.chapter]!.trimA, resolution: RES }).setOrigin(0.5, 0);
        t.setScale(b.w / t.width, 0.92);
        view.add([t, this.add.rectangle(0, 0, b.w, 2.5, 0xffffff, 0.55).setOrigin(0)]);
      } else if (shape) {
        for (let y = shape.y; y < shape.y + shape.h; y++) for (let x = shape.x; x < shape.x + shape.w; x++) view.add(tile(x, y, shape.x, shape.y));
        if (def.springs?.includes(b.id)) view.add(this.add.image(b.w / 2, 24, 'spring').setScale(1 / RES));
      } else view.add(this.add.image(b.w / 2, 0, 'glove').setOrigin(0.5, 0).setScale(1 / RES).setFlipX(!!def.props?.find((p) => p.id === b.id)?.flip));
      if (def.blinks?.some((f) => f.block === b.id)) for (const bx of [4, b.w / 2, b.w - 4]) view.add(this.add.image(bx, b.h + 5, `${ch}.bulb`).setScale(1 / RES));
      return view;
    };
    this.blockViews = sim.state.blocks.map(face);
    this.known = sim.state.blocks.map(() => 0);
    this.wasDry = true;
    this.popLine = false;

    // Still water: a dark sheet, with a flipped copy of everything that is really there.
    const wet = def.water !== undefined;
    this.mirrors = sim.state.blocks.map((b) => (wet && !def.unreal?.includes(b.id) ? face(b).setScale(1, -1).setAlpha(0.6).setDepth(0.8) : null));
    this.mirrorHero.setVisible(wet);
    this.mirrorBalloon.setVisible(wet);
    this.ripples = null;
    if (wet) {
      const y = def.water! * TILE;
      keep(this.add.rectangle(-20, y, cols * TILE + 40, rows * TILE - y + 20, 0x2c3560, 0.86).setOrigin(0).setDepth(0.5));
      keep(this.add.rectangle(-20, y, cols * TILE + 40, 2, 0xfff1d6, 0.5).setOrigin(0).setDepth(0.6));
      this.ripples = keep(this.add.graphics().setDepth(0.9));
    }
    this.decoyViews = (def.decoys ?? []).map((d) => keep(this.add.image((d.x + 0.5) * TILE, (d.y + 0.5) * TILE, 'balloon').setOrigin(0.5, 0.23).setDepth(5)));
    if (def.chapter > 1) for (const id of def.springs ?? []) {
      const b = blocks.find((q) => q.id === id)!;
      keep(this.add.image((b.x + b.w / 2) * TILE, b.y * TILE, 'striker').setOrigin(0.5, 1).setScale(1 / RES).setDepth(0));
    }
    for (const s of def.signs ?? []) {
      let foot = Math.ceil(s.y);
      while (foot < rows && !filled(Math.floor(s.x), foot)) foot++;
      keep(this.add.rectangle(s.x * TILE, s.y * TILE, 5, (foot - s.y) * TILE, 0x33213d).setOrigin(0.5, 0).setDepth(-1));
      this.signs.set(s.id, keep(this.add.text(s.x * TILE, s.y * TILE, s.text, {
        fontFamily: 'Rye, Georgia, serif', fontSize: '15px', color: '#33213d', backgroundColor: '#fbe6c2', padding: { x: 8, y: 5 }, resolution: RES,
      }).setOrigin(0.5).setDepth(0).setAngle(s.id === 'low' ? 2 : -2)));
    }
    this.pictures = (def.pictures ?? []).map(({ id, x, y }) => {
      const px = (x + 0.5) * TILE, py = (y + 1) * TILE;
      keep(this.add.rectangle(px, py, 4, 46, 0x33213d).setOrigin(0.5, 1).setDepth(0));
      return { img: keep(this.add.image(px, py - 34, `drawing.${id}`).setOrigin(0.5, 1).setDepth(1)), x: px, y: py, near: 0 };
    });
    // Never explained, and not always the same thing twice.
    for (const [x, y, ...items] of odd?.things ?? []) keep(this.add.image((x + 0.5) * TILE, (y + 1) * TILE + 1, `${here}.odd.${items[attempt % items.length]}`).setOrigin(0.5, 0.98).setScale(1 / RES).setDepth(-0.5));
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
      return keep(this.add.image(x + 33, y - 58, 'glow').setScale(0.9 / RES).setDepth(3).setAlpha(i <= bench ? 1 : 0));
    });
    // What the moving floors are fixed to: a watch face, or the rim of the big wheel.
    for (const o of (def.orbits ?? []).filter((q, i, all) => all.findIndex((z) => z.x === q.x && z.y === q.y) === i)) {
      const g = keep(this.add.graphics().setDepth(-2)), [cx, cy, cr] = [o.x * TILE, o.y * TILE, o.r * TILE], pale = Phaser.Display.Color.HexStringToColor(PALETTES[def.chapter]!.trimA).color;
      if (def.looks?.[o.block]) {
        g.lineStyle(5, pale, 0.22).strokeCircle(cx, cy, cr).lineStyle(2, pale, 0.16);
        for (let i = 0; i < 8; i++) g.lineBetween(cx, cy, cx + Math.cos((i * Math.PI) / 4) * cr, cy + Math.sin((i * Math.PI) / 4) * cr);
      } else {
        g.fillStyle(pale, 0.1).fillCircle(cx, cy, cr + 34).lineStyle(6, pale, 0.4).strokeCircle(cx, cy, cr + 34);
        for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, long = i % 3 ? 10 : 20; g.lineStyle(i % 3 ? 2 : 4, pale, 0.45).lineBetween(cx + Math.cos(a) * (cr + 26), cy + Math.sin(a) * (cr + 26), cx + Math.cos(a) * (cr + 26 - long), cy + Math.sin(a) * (cr + 26 - long)); }
        // Ten to four. It has stopped.
        g.lineStyle(6, pale, 0.4).lineBetween(cx, cy, cx + 58, cy + 34).lineStyle(3, pale, 0.45).lineBetween(cx, cy, cx - 88, cy - 50).fillStyle(pale, 0.6).fillCircle(cx, cy, 6);
      }
    }
    this.lanternViews = lanterns.map((l) => {
      const v = keep(this.add.container(l.x, l.y).setDepth(6));
      v.add([this.add.image(0, 0, 'glow').setScale(1.1 / RES), this.add.image(0, 0, 'lantern').setScale(1 / RES)]);
      return v;
    });
    this.clock = 0;
    this.stillFor = 0;
    this.crouch = 0;
    this.balloonLift = 0;
    this.staged = false;
    this.fogAt = attempt ? 1 : 0; // Trying again must not lift the fog.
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
    this.pal.show(!!def.companion);
    this.pal.alpha(1);
    this.pal.place(p.x + PLAYER.w / 2 - BESIDE, p.y + PLAYER.h);
    this.remember();
    this.view.zoom = 1;
    this.aim(1, true);
    this.fresh = true;
    // Memory matters on phones. By now nothing shows the scenery of an earlier chapter.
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
    // As far as the player has come. After the story, it is morning.
    const { room, attempt, finished } = this.host.save, chapter = finished && !room && !attempt ? 5 : ROOMS[room]!.chapter;
    this.load_({ ...TITLE, chapter, ...(chapter === 2 && { dark: 0.3 }), ...(chapter === 4 && { snow: true }), ...(chapter === 3 && { snowfall: [-60, 40] as [number, number] }) }, 0);
    this.hero.setVisible(false);
    this.titleAt = 0;
  }
  /** Flies in from the title. `swap` starts the game, while nothing can be seen. */
  enter(chapter: number, from: Point, swap: () => void): void { this.tunnel ??= new Tunnel(this, chapter, from, swap); }

  /** Starts a room. Retries begin at once; a new room lets the player float down into it. */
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
    this.mode = arrive ? 'arrive' : 'play';
    this.wait = ARRIVE;
    if (!this.tunnel) this.greet(); // While he is still floating down, so there is time to listen.
    const newest = this.lanternViews.at(-1);
    if (!arrive && attempt > 0 && newest) {
      // The light left by the last fall catches.
      this.fx.spark(newest.x, newest.y, 14);
      this.fx.ring(newest.x, newest.y, 0.45, 2.4);
      if (!this.calm) this.tweens.add({ targets: newest, scale: { from: 0, to: 1 }, duration: 480, ease: 'Back.easeOut' });
    }
  }
  private greet(): void {
    const { attempt } = this.sim, { captions, save } = this.host;
    const opening = this.sim.def.opening?.[attempt] as LineId | undefined;
    if (opening && this.host.tell(opening)) { /* Said for the first time. */ }
    else if (this.sim.def.quiet) return;
    else if (attempt >= 2 && attempt % 3 === 2 && !captions.busy) {
      const lines = this.sim.def.chapter > 2 ? LATE_FALL_LINES : FALL_LINES;
      captions.say(lines[this.fallCount++ % lines.length]!);
    }
    if (save.room === 0 && attempt === 0) this.host.hint('Arrow keys or A / D to move, Space to jump', 'Use the buttons to move and jump');
  }

  /** The opening. See Intro.ts. */
  intro(first: boolean, done: () => void): void {
    this.load_(ROOMS[0]!, 0);
    this.mode = 'film';
    const open = () => { this.film = intro(this, () => { this.film = null; done(); }); };
    if (first) this.film = foreword(this, () => { this.host.skipHint(); open(); }); else open();
  }

  /** The hill at the end of a chapter, and the walk into the next one. See Interlude.ts. */
  hill(chapter: number, falls: number, next: number, done: () => void): void { interlude(this, chapter, falls, next, done); }
  ending(falls: number, done: () => void): void { ending(this, falls, done); }
  /** Where the player stands when a room begins. */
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
    // A new room was built after the picture was drawn. Draw it now, or its bare pieces show for one frame, beside the curtain.
    if (this.fresh) { this.fresh = false; this.world_(DT, held); }
    // Last, so that it follows the picture it covers.
    if (this.tunnel && !this.tunnel.update(secs)) { this.tunnel = null; if (this.mode === 'arrive' || this.mode === 'play') this.greet(); }
  }
  /** Draws the same view with more or fewer pixels. The page stretches it to fit. */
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
      // Jump does not skip, but it says what does.
      if (pressed && this.film!.time > 0.6 && !this.film!.locked && this.film!.hold === null) this.host.skipHint();
      this.film!.update(secs);
      return;
    }
    if (this.mode === 'title') {
      this.titleAt += secs;
      this.cover.setAlpha(1 - Phaser.Math.Clamp(this.titleAt / 0.9, 0, 1));
      // A slow look along the skyline, and back again.
      this.aim(secs, true, { x: 900 - (this.calm ? 0 : 420 * Math.cos(this.titleAt * 0.03)), y: 270 });
      this.draw(1, secs, true);
      return;
    }
    if (this.mode === 'arrive') { this.arrive(secs); return; }
    if (this.mode === 'leaving') { this.leave(secs); return; }
    if (this.mode === 'falling') {
      this.wait -= secs;
      this.cover.setAlpha(Phaser.Math.Clamp(1 - this.wait / 0.18, 0, 1));
      this.draw(1, secs);
      if (this.wait <= 0) this.host.retry();
      return;
    }
    if (this.mode === 'play') {
      this.clock += secs * (this.host.save.settings.slow ? 0.75 : 1) * this.haste;
      while (this.clock >= DT && this.mode === 'play') {
        this.clock -= DT;
        this.remember();
        if (!this.truth && !this.awaited && reachesStillWater(this)) this.awaited = true;
        const input = this.awaited ? NO_INPUT : this.script ? (this.script.shift() ?? NO_INPUT) : held;
        this.sim.step(input);
        for (const e of this.sim.events) this.react(e);
        this.watchIdle(input);
      }
      if (this.mode === 'play' && this.awaited && bothOverStillWater(this)) reflection(this, () => { this.awaited = false; this.mode = 'play'; });
    }
    this.aim(secs);
    this.draw(this.mode === 'play' ? this.clock / DT : 1, secs);
  }

  /** Floats down into a new room with the coat open. */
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
    this.fx.land(p.x + PLAYER.w / 2, p.y + PLAYER.h, 0.4);
    this.host.audio.play('land');
  }

  /** Takes the balloon's string and is carried up and away. */
  private leave(secs: number): void {
    // He hangs in the air until the voice has finished what it is saying.
    if (LEAVE - this.wait >= 1 && this.hung < 14 && this.host.captions.keeping) this.hung += secs; else this.wait -= secs;
    const t = LEAVE - this.wait, swing = t + this.hung, { player: p, balloon: b } = this.sim.state, time = this.time.now / 1000;
    const grab = ramp(t, 0, 0.35), up = Math.max(0, t - 0.4) ** 2 * 125, sway = Math.sin(swing * 3.4) * 10 * ramp(t, 0.4, 1);
    const hx = Phaser.Math.Linear(p.x + PLAYER.w / 2, b.x + 6, grab) + sway;
    const hy = Phaser.Math.Linear(p.y + PLAYER.h, Math.min(p.y + PLAYER.h, b.y + 74), grab) - up;
    this.hero.update({ frame: 'hang', x: hx, y: hy, face: 1, tilt: Math.cos(swing * 3.4) * 0.12 * grab }, secs, time, this.calm);
    if (this.pal.shown) {
      // Neither of them goes anywhere without the other now.
      this.pal.toward(hx - 30, hy + 30 * Math.min(1, up / 40), secs, 12);
      this.pal.update(secs, time, this.calm, 1, { x: hx - 5, y: hy - 18 });
    }
    this.aim(secs, false, { x: hx, y: hy - 40 });
    this.draw(1, secs, true);
    this.balloon.setVisible(true).setPosition(hx + 6, hy - 72).setAngle(Math.cos(swing * 3.4) * 7);
    this.glow.setPosition(hx + 6, hy - 72);
    if (!this.calm && Math.random() < secs * 14) this.fx.spark(hx, hy - 10, 1);
    // Between rooms a curtain falls. At a chapter's end the evening simply goes dark.
    if (this.host.chapterEnds) this.cover.setAlpha(ramp(t, 1.2, LEAVE - 0.1));
    else if (t > 1.45 && !this.curtainTo) { this.curtainTo = 1; this.host.audio.play('curtain'); }
    if (this.wait <= 0) this.host.advance();
  }

  private watchIdle(i: Input): void {
    this.stillFor = i.left || i.right || i.jump ? 0 : this.stillFor + DT;
    if (this.sim.def.quiet) return; // He sits down and waits, and nobody says anything.
    if (this.stillFor > 9 && this.stillFor % 21 < 9.05 && this.stillFor % 21 >= 9 && !this.host.captions.busy) {
      this.host.captions.say(IDLE_LINES[this.idleCount++ % IDLE_LINES.length]!);
    }
  }

  private react(e: SimEvent): void {
    const { audio, captions, save } = this.host, { player: p, blocks } = this.sim.state;
    const shake = (ms: number, by: number) => { if (save.settings.shake && !this.calm) this.cameras.main.shake(ms, by / 2 / this.sharp); }; // Phaser scales this by the zoom.
    const x = p.x + PLAYER.w / 2, y = p.y + PLAYER.h;
    switch (e.type) {
      case 'wrap':
        // The same place again. Nothing on screen may show the seam.
        this.view.x += e.by; this.prev.x += e.by; this.travel -= e.by;
        this.hero.settle(x, y);
        return;
      case 'tumble': shake(320, 0.01); this.host.buzz('tumble'); this.host.tumbled(); if (captions.offer(TUMBLE_LINES[this.tumbles % TUMBLE_LINES.length]!)) this.tumbles++; break;
      case 'caught': this.host.buzz('caught'); if (this.sim.def.companion) this.host.tell('home.caught'); this.fx.spark(x, y - 20, 8); break;
      case 'say': this.host.tell(e.line as LineId, e.wait); return;
      case 'hint': this.host.hint(e.text); return;
      case 'sign': this.signs.get(e.sign)?.setText(e.text); return;
      case 'land': {
        if (e.speed < 90) return;
        const power = Phaser.Math.Clamp((e.speed - 250) / (MOVE.maxFall - 250), 0, 1);
        this.hero.kick(0.25 + power * 0.9);
        if (p.on && this.sim.def.looks?.[p.on] === 'duck') audio.play('quack');
        this.crouch = 0.05 + power * 0.22;
        this.fx.land(x, y, power);
        if (power > 0.55) { shake(170, 0.003 + power * 0.006); this.host.buzz('thud'); audio.play('crash'); } else audio.play('land');
        return;
      }
      case 'jump': this.hero.kick(-0.5); this.fx.jump(x, y); break;
      case 'glide': this.hero.kick(-0.25); break;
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
      case 'drop': { const b = blocks.find((q) => q.id === e.block)!; this.fx.crumble(b.x, b.y, b.w); shake(140, 0.004); if (Math.abs(b.x + b.w / 2 - x) < 480) this.host.buzz('crumble'); break; }
      case 'spring': this.host.buzz('spring'); this.hero.kick(-1); this.fx.land(x, y, 0.5); if (this.sim.def.chapter > 1) { audio.play('bell'); this.fx.spark(x, y - 262, 16); } break;
      case 'shove': shake(200, 0.009); this.host.buzz('shove'); this.hero.kick(0.8); this.fx.confetti(x, p.y, 24); this.fx.ring(x, p.y + 10, 0.8, 2.4); break;
      case 'done':
        // Being found, and the last step of all, end in their own way.
        if (this.sim.def.endless) { found(this, () => this.host.advance()); return; }
        if (!ROOMS[this.host.save.room + 1]) { this.host.advance(); return; }
        this.fx.confetti(this.sim.state.balloon.x + 13, this.sim.state.balloon.y + 10, 26);
        captions.settle();
        this.mode = 'leaving';
        this.wait = LEAVE;
        this.hung = 0;
        break;
      case 'fall': this.host.buzz('fall'); this.mode = 'falling'; this.wait = RESPAWN; this.host.fell(this.sim.lanternFromFall(), this.sim.state.bench); break;
      default: break;
    }
    audio.play(e.type);
  }

  private remember(): void {
    const { player, balloon, blocks } = this.sim.state;
    this.prev = { x: player.x, y: player.y, bx: balloon.x, by: balloon.y, blocks: blocks.map((b) => ({ x: b.x, y: b.y })) };
  }

  get left() { return this.view.x - 480; }
  get top() { return this.view.y - 270; }
  /** Moves the view toward the player, a little ahead of where they are going. */
  aim(secs: number, snap = false, at?: Point): void {
    const p = this.sim.state.player, { cols, rows } = this.sim.room;
    const idle = this.mode === 'play' && (this.stillFor > 4 || (this.sim.def.endless && p.still > 60)) && !this.calm;
    if (this.mode !== 'film') this.view.zoom += ((idle ? 1.2 : 1) - this.view.zoom) * (1 - Math.exp(-secs * (idle ? 0.5 : 4)));
    const hw = 480 / this.view.zoom, hh = 270 / this.view.zoom;
    const to = at ?? { x: p.x + PLAYER.w / 2 + (snap ? 0 : p.facing * 50 + p.vx * 0.3), y: p.y - 20 + (snap ? 0 : Phaser.Math.Clamp(p.vy, 0, 500) * 0.22) };
    // Here the reflections matter more than the sky.
    if (!at && this.sim.def.companion && this.sim.def.water) to.y += 95;
    const x = Phaser.Math.Clamp(to.x, hw, cols * TILE - hw), y = Phaser.Math.Clamp(to.y, hh, rows * TILE - hh);
    this.view.x = snap ? x : this.view.x + (x - this.view.x) * (1 - Math.exp(-secs * 3.8));
    this.view.y = snap ? y : this.view.y + (y - this.view.y) * (1 - Math.exp(-secs * 5));
    this.view.x = Phaser.Math.Clamp(this.view.x, hw, cols * TILE - hw);
    this.view.y = Phaser.Math.Clamp(this.view.y, hh, rows * TILE - hh);
    this.cameras.main.setZoom(this.sharp * this.view.zoom).centerOn(this.view.x, this.view.y);
  }

  /** `k` blends the last two ticks so motion is smooth on any screen. */
  draw(k: number, secs: number, staged = false): void {
    const { player: p, balloon: b, blocks, status, used, tick } = this.sim.state;
    const mix = (a: number, z: number) => a + (z - a) * k;
    const time = this.time.now / 1000, calm = this.calm;
    if (!staged) {
      const x = mix(this.prev.x, p.x) + PLAYER.w / 2, y = mix(this.prev.y, p.y) + PLAYER.h;
      const look: HeroLook = { frame: 'idle', x, y, face: p.facing };
      const moving = Math.abs(p.vx) > 22;
      // Left alone, he looks back the way he came.
      if (this.sim.def.quiet && this.stillFor > 3.5) look.face = -1;
      this.crouch = Math.max(0, this.crouch - secs);
      if (!p.grounded) {
        look.frame = p.gliding ? `glide${Math.floor(time * 7) % 2}` : p.vy < 0 ? 'jump' : 'fall';
        look.tilt = p.lock > 0 ? time * 14 % (Math.PI * 2) : (p.vx / MOVE.speed) * (p.gliding ? 0.24 : 0.1);
      } else if (moving) {
        look.frame = p.vx * p.facing < 0 ? 'skid' : this.hero.runFrame();
        look.tilt = (p.vx / MOVE.speed) * 0.07;
        this.stepDust += Math.abs(p.vx) * secs;
        if (this.stepDust > 58) { this.stepDust = 0; this.fx.step(x - p.facing * 8, y); }
      } else if (this.crouch > 0) look.frame = 'crouch';
      else if (this.stillFor > 6) look.frame = 'sit';
      else if (this.stillFor > 2.5) look.frame = 'rest';
      const saved = this.sim.state.rescue;
      if (saved) { look.frame = 'hang'; look.tilt = calm ? 0 : Math.sin(saved.t * 0.13) * 0.16 * (1 - saved.t / saved.n); }
      this.hero.update(look, secs, time, calm);
      if (this.pal.shown && this.mode !== 'falling') {
        this.pal.follow(this.sim, secs);
        // The scarf goes round his chest, wherever he is.
        const grip = saved && { x, y: y - 21, thrown: ramp(saved.t, 2, 11), pull: ramp(saved.t, 10, HANG) * (1 - ramp(saved.t, saved.n - 12, saved.n)) };
        this.pal.update(secs, time, calm, this.pal.feet.face, grip || undefined);
      }
    }
    if (this.mode === 'title') { this.balloon.setVisible(false); this.glow.setVisible(false); }
    else if (!(this.mode === 'film' && (this.stage.visible || !this.balloon.visible))) {
      const bx = mix(this.prev.bx, b.x) + 13, by = mix(this.prev.by, b.y) + 16 - this.balloonLift + (calm ? 0 : Math.sin(time * 2) * 3);
      const away = b.tween ? (b.tween.x1 - b.tween.x0) * 0.02 : 0;
      this.balloon.setPosition(bx, by).setScale(1 / RES).setAlpha(1).setAngle(calm ? 0 : Math.sin(time * 1.3) * 4 - Phaser.Math.Clamp(away, -16, 16)).setVisible(status !== 'done');
      this.glow.setPosition(bx, by).setAlpha(1).setVisible(!this.sim.def.quiet);
      if (this.sim.def.endless) this.balloon.setVisible(false);
      if (b.tween && !calm && Math.random() < secs * 30) this.fx.spark(bx, by + 24, 1);
    }
    blocks.forEach((s: Block, i) => {
      const was = this.prev.blocks[i] ?? s, v = this.blockViews[i]!;
      const jumped = Math.abs(was.x - s.x) > TILE;
      v.setPosition(jumped ? s.x : mix(was.x, s.x), mix(was.y, s.y)).setVisible(s.visible);
      const def = this.sim.def;
      if (def.looks?.[s.id] && !calm) v.setRotation(Math.sin(time * 1.7 + i) * 0.025);
      const belt = def.belts?.find((q) => q.blocks.includes(s.id));
      if (belt) v.setAlpha(Phaser.Math.Clamp(Math.min(s.x - belt.from * TILE, belt.to * TILE - s.x) / 26, 0, 1));
      const blink = def.blinks && !s.dropping && this.mode !== 'film' ? this.sim.blinkAt(s.id) : null;
      if (blink) v.setVisible(true).setAlpha(!blink.on ? 0.13 : blink.left < 34 ? (calm ? 0.55 : blink.left % 10 < 5 ? 0.45 : 0.9) : 1);
      if (def.unseen?.includes(s.id)) {
        // Standing on it, or a nearby light, brings it into sight for a while.
        const seen = p.on === s.id || this.sim.lanterns.some((l) => Math.hypot(l.x - s.x - s.w / 2, l.y - s.y) < 130);
        this.known[i] = Math.max(0, Math.min(1, this.known[i]! + (seen ? secs * 6 : -secs * 0.5)));
        v.setAlpha(this.known[i]!);
      }
      this.mirrors[i]?.setPosition(v.x, 2 * (def.water ?? 0) * TILE - v.y);
    });
    // A picture leans in to be looked at.
    for (const pic of this.pictures) {
      const near = Math.abs(p.x + PLAYER.w / 2 - pic.x) < 85 && Math.abs(p.y + PLAYER.h - pic.y) < 90;
      pic.near += ((near ? 1 : 0) - pic.near) * (1 - Math.exp(-secs * 5));
      pic.img.setScale((0.62 + pic.near * 0.58) / RES).setRotation(calm ? 0 : Math.sin(time * 0.9 + pic.x) * 0.02 * (1 - pic.near * 0.7));
    }
    this.lanternViews.forEach((v, i) => {
      const l = this.sim.lanterns[i]!;
      v.y = l.y + (calm ? 0 : Math.sin(time * 1.8 + i * 2) * 3);
      if (!used[i] && !calm) v.setRotation(Math.sin(time * 1.2 + i) * 0.08);
    });
    this.decoyViews.forEach((v, i) => {
      const gone = this.sim.state.popped[i]! > tick, size = v.scaleX * RES;
      v.setScale((gone ? 0 : Math.min(0.94, size + secs * 4)) / RES).setAngle(calm ? 0 : Math.sin(time * 1.3 + i) * 5);
    });
    if (this.mode === 'film' && !this.balloon.visible) this.glow.setVisible(false);
    if (this.ripples) this.drawWater(time);
    const { left, top } = this;
    const { hours } = this.sim.def;
    if (hours) this.backdrop.night = along(hours, this.view.x / TILE);
    this.backdrop.update(time, secs, left + this.travel, top, this.sim.room.rows * TILE - 540, calm, left);
    this.drawWeather(time, secs);
    const { climb, chapter } = this.sim.def;
    if (this.mode === 'play') this.host.audio.climb(climb ? Phaser.Math.Clamp(1.1 - (p.y / (this.sim.room.rows * TILE)) * 1.1, 0, 1) : chapter === 3 ? 0.4 : 1);
    if (this.mode === 'play' || this.staged) this.fx.drift(secs, left, top);
    this.paper.setPosition(left - 20, top - 20).setTilePosition(left * RES, top * RES);
    this.cover.setPosition(left - 20, top - 20);
    this.curtain.setVisible(this.curtainAt > 0.001).setPosition(left, top - 600 * (1 - this.curtainAt * this.curtainAt * (3 - 2 * this.curtainAt)));
  }

  private drawWeather(time: number, secs: number): void {
    const { def, lanterns } = this.sim, { left, top } = this, gust = this.sim.gustAt();
    const live = this.mode === 'play' || this.mode === 'falling';
    if (live && gust.on !== this.windy) { this.windy = gust.on; if (gust.on) this.host.audio.play('wind'); }
    // It stirs just before it blows.
    this.weather.update(secs, time, left, top, def.snowfall ? Phaser.Math.Clamp((this.view.x / TILE - def.snowfall[0]) / (def.snowfall[1] - def.snowfall[0]), 0, 1) : def.snow || def.gust ? 1 : 0, !live ? 0 : gust.on ? 1 : gust.left < 28 ? 0.3 : 0, def.gust?.dir ?? -1, this.calm);
    this.fogAt = def.fog ? Math.min(1, this.fogAt + secs / 1.6) : 0;
    const r = (def.fog ?? 0) * TILE * 1.25, { img } = this.hero;
    this.weather.fog(this.fogAt * (def.endless ? 0.985 : 0.9), def.endless ? '#23252c' : '#4a4c54', left, top, !def.fog ? [] : [
      { x: img.x, y: img.y - 24, r }, ...lanterns.map((l) => ({ x: l.x, y: l.y, r: 150 })),
      ...(def.benches ?? []).map((b, i) => ({ x: (b.x + 0.5) * TILE, y: b.y * TILE, r: i <= this.sim.state.bench ? 150 : 60 })),
      ...(def.endless ? [] : [{ x: this.balloon.x, y: this.balloon.y, r: 100 }]),
      ...(this.pal.shown ? [{ ...this.pal.light, r: this.palLight }] : []),
    ]);
  }

  /** SPOILER: he is the grown man, and Wren is the little one with the balloon. Their hands meet when they stand side by side. */
  private drawTruth(y: number): void {
    const { img } = this.hero, { pal } = this, on = this.truth > 0, size = BESIDE / PAIR.apart, side = img.x >= pal.x ? 1 : -1;
    const show = (o: Phaser.GameObjects.Image, who: 'old' | 'kid', x: number, foot: number, walking: boolean, face: number, hop: number) => {
      const frame = walking ? `.walk${Math.floor(Math.abs(x) / (who === 'old' ? 7 : 4.5)) % WALK_FRAMES}` : hop >= 1 ? `.hop${Math.min(HOPS, Math.floor(hop))}` : '';
      o.setVisible(on).setTexture(`true.${who}${frame}`).setOrigin(PAIR[who] / PAIR.w, PAIR.foot / PAIR.h).setPosition(x, 2 * y - foot).setScale((face * size) / RES, -size / RES).setAlpha(foot < y ? this.truth : 0);
    };
    const running = this.mode === 'play' && Math.abs(this.sim.state.player.vx) > 22;
    // In the drawing he looks left and the child looks right.
    show(this.mirrorOld, 'old', img.x, img.y, running, running ? -this.sim.state.player.facing : side, this.kidHop);
    show(this.mirrorKid, 'kid', pal.x, pal.y, this.mode === 'play' && pal.frame.startsWith('walk') && !pal.feet.hop, running ? pal.feet.face : side, pal.feet.hop ? 4 : this.kidHop);
    this.mirrorLight.setVisible(on).setPosition((img.x + pal.x) / 2, 2 * y - Math.max(img.y, pal.y) + 48).setScale(3.4 / RES, 2.6 / RES).setAlpha(this.truth * 0.9);
  }

  /** Reflections and ripples. SPOILER: the figure in the water stands a little taller, like a grown man. */
  private drawWater(time: number): void {
    const y = this.sim.def.water! * TILE, { img } = this.hero, calm = this.calm;
    const wobble = calm ? 0 : Math.sin(time * 3) * 0.02;
    this.mirrorHero.setTexture(img.texture.key).setPosition(img.x, 2 * y - img.y).setScale(img.scaleX * 0.98, -img.scaleY * (1.28 + wobble)).setRotation(-img.rotation).setAlpha(img.y < y ? 0.62 : 0).setVisible(img.visible);
    if (this.sim.def.companion) {
      // At first the water shows only what everybody sees.
      this.mirrorHero.setOrigin(0.5, 58 / 62).setScale(img.scaleX, -img.scaleY).setAlpha(img.y < y ? 0.62 * (1 - this.truth) : 0);
      this.mirrorPal.setTexture(`tall.${this.pal.frame}`).setOrigin(0.5, TALL.foot / TALL.h).setPosition(this.pal.x, 2 * y - this.pal.y).setScale(this.pal.img.scaleX, -this.pal.img.scaleY).setAlpha(this.pal.y < y ? 0.62 * (1 - this.truth) : 0).setVisible(this.pal.shown);
      this.drawTruth(y);
    } else this.mirrorHero.setOrigin(0.5, 58 / 62);
    this.mirrorBalloon.setPosition(this.balloon.x, 2 * y - this.balloon.y).setScale(1 / RES, -1 / RES).setAlpha(0.55).setVisible(this.balloon.visible && this.balloon.y < y);
    const g = this.ripples!.clear();
    for (let i = 0; i < 26; i++) {
      const row = i % 7, w = 26 + ((i * 37) % 50), drift = calm ? 0 : time * (6 + row * 2);
      const x = this.left + ((((i * 167 + drift) % 1080) + 1080) % 1080) - 60;
      g.lineStyle(1.4, 0xfff1d6, (0.05 + 0.09 * Math.abs(Math.sin(time * 0.8 + i))) * (1 - 0.8 * this.still)).lineBetween(x, y + 9 + row * 17, x + w, y + 9 + row * 17);
    }
    const p = this.sim.state.player, dry = p.y + PLAYER.h < y + 6;
    if (this.wasDry && !dry && this.mode === 'play') { this.fx.splash(p.x + PLAYER.w / 2, y); this.host.audio.play('splash'); }
    this.wasDry = dry;
  }
}
