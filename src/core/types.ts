/** Everything is in tiles and seconds. */
export interface Rect { x: number; y: number; w: number; h: number }

export type Trigger =
  | { enter: Rect }
  | { landOn: string }
  /** seconds without moving */
  | { still: number }
  | { after: number };

export type Action = { delay?: number } & (
  /** back: seconds until it is there again */
  | { do: 'drop'; block: string; back?: number }
  | { do: 'mend'; block: string }
  | { do: 'move'; block: string; dx: number; dy: number; secs: number }
  /** like move, but from where the block started, so it's safe to repeat */
  | { do: 'send'; block: string; dx: number; dy: number; secs: number }
  | { do: 'show'; block: string }
  | { do: 'hide'; block: string }
  | { do: 'spring'; block: string; vy: number }
  | { do: 'shove'; vx: number; vy: number; lock: number }
  | { do: 'balloon'; x: number; y: number; secs: number }
  /** keeps the player on this block until the scene starts */
  | { do: 'stay'; block: string }
  /** turns a drum over. It still does what it did, but it looks like the other kind */
  | { do: 'turn'; block: string; skin: Skin }
  /** sets off a hazard that waits */
  | { do: 'strike'; hazard: string }
  /** ends the room without the balloon, once they've landed */
  | { do: 'finish' }
  | { do: 'sign'; sign: string; text: string }
  /** wait: let the previous line finish first */
  | { do: 'say'; line: string; wait?: boolean }
  | { do: 'hint'; text: string }
  /** stops for a moment and looks at this block while the line is said */
  | { do: 'focus'; block: string; line: string }
  /** shows how to float, until they do it */
  | { do: 'teach' }
);

export interface Trap {
  when: Trigger;
  /** the first try is 0. of, is: only on every second try, for example */
  attempts?: { min?: number; max?: number; of?: number; is?: number };
  /**
   * Seconds until it can fire again, once the player has left the trigger.
   * Use it for anything you need to get through the room, or people get stuck.
   */
  repeat?: number;
  /** a surprise. These keep quiet while the story is being told, and give up on somebody who has been caught often */
  trick?: boolean;
  /** only when this block isn't at its start and the player isn't on it */
  away?: string;
  actions: Action[];
}

/** back and forth. arc makes the middle dip, like a swing */
export interface Loop { block: string; dx: number; dy: number; secs: number; phase?: number; arc?: number }
/** steam, lifts you if your coat is open */
export interface Wind extends Rect { speed?: number }
/** like a shooting gallery: all go one way, then start over. Tiles per second */
export interface Belt { blocks: string[]; from: number; to: number; speed: number }
/** comes and goes, but stays on near a lantern */
export interface Blink { block: string; on: number; off: number; phase?: number }
/** goes round in a circle. back: the other way. ticks: in steps like a clock hand, this many to a turn */
export interface Orbit { block: string; x: number; y: number; r: number; secs: number; phase?: number; back?: boolean; ticks?: number }
/** sideways wind, pushes you if your coat is open. It never gets up while he is in the air. Only between two tiles, or everywhere */
export interface Gust { dir: 1 | -1; on: number; off: number; between?: [from: number, to: number] }
export type Skin = 'stripes' | 'stars' | 'blank';
/**
 * Three tiles wide. Throws you or holds you, and the skin is all you have to go by.
 * vy: how hard. fickle: changes its mind every time you land on it. bell: has a bell to hit
 * quick: throws at once, so nobody can hop off first
 */
export interface Drum { block: string; skin: Skin; throws: boolean; vy?: number; fickle?: boolean; label?: string; bell?: boolean; quick?: boolean }
/**
 * What knocks him over, or makes him lose his way. He sets out again, just as after a fall.
 * nails: y is the floor they stick out of, or with `down` the top of the board they hang from. Always there, unless it waits
 * mallet, pendulum: swings from x, y, on a handle of r tiles, arc radians to each side. One go is there and back
 * ball, word: goes from x, y by dx, dy. A word that falls gets faster
 * roller: the big clock. Its front starts at x and goes dx along, and there is no way over it
 * dark: after secs, everybody between x and x + w who isn't beside a lamp or a lantern has lost their way
 */
export interface Hazard {
  id: string; look: 'nails' | 'mallet' | 'pendulum' | 'ball' | 'word' | 'roller' | 'dark';
  x: number; y: number; w?: number; h?: number;
  /** how long one go takes */
  secs: number;
  /** starts again this often. Without it, nothing moves until a trap says so */
  every?: number; phase?: number;
  waits?: boolean; down?: boolean; r?: number; arc?: number; dx?: number; dy?: number; text?: string;
}
export type Look = 'duck' | 'horse' | 'boat' | 'gondola';
export interface Point { x: number; y: number }

export interface Prop { id: string; look: 'glove'; x: number; y: number; w: number; h: number; flip?: boolean }
export interface Picture extends Point { id: 'poster' | 'build' | 'wheel' | 'fish' | 'hat' | 'torn' | 'outline' | 'new' | 'nameless' }
/** things that are shut for the winter. Scenery only, never near a floor that matters */
export type Shut = 'carousel' | 'booth' | 'stall' | 'wagon' | 'crates' | 'posts' | 'snowman' | 'drum';
export interface Scenery extends Point { id: Shut; flip?: boolean }
export interface Sign { id: string; x: number; y: number; text: string }

export interface RoomDef {
  id: string;
  chapter: number;
  /**
   * The room as text, one or more screens of 32 tiles. Shorter ones line up at the bottom.
   * # is solid, . is empty, P is the start and B is the balloon.
   * Each lowercase letter is a block that traps can move, and it has to be a rectangle.
   */
  map: string[];
  height?: number;
  hidden?: string[];
  /** how long each important line takes to read, in seconds. Filled in by rooms/index.ts */
  hush?: Record<string, number>;
  drums?: Drum[];
  hazards?: Hazard[];
  props?: Prop[];
  loops?: Loop[];
  belts?: Belt[];
  blinks?: Blink[];
  /** the row where the water starts */
  water?: number;
  /** water that is only there to fall into: nothing but what floats on it has a reflection, or a trick floor would give itself away */
  pool?: boolean;
  /** the tiles where the reflection changes */
  stillWater?: [from: number, to: number];
  /** real floor, but you only see it in the water */
  unseen?: string[];
  /** looks solid, but you fall through */
  unreal?: string[];
  /** other balloons: they pop, throw you up and come back */
  decoys?: Point[];
  orbits?: Orbit[];
  gust?: Gust;
  words?: Record<string, string>;
  /** shows unseen blocks by the snow on them */
  snow?: boolean;
  /** how many tiles you can see */
  fog?: number;
  /** always leave ground underneath, the solver counts on it */
  climb?: boolean;
  /** someone is there to catch you */
  companion?: boolean;
  /** no voice, no music, no balloon light */
  quiet?: boolean;
  /** loops forever, no balloon */
  endless?: boolean;
  /** 0 dusk, 1 night */
  dark?: number;
  /** [tile, dark], left to right */
  hours?: [x: number, dark: number][];
  /** starts at the first tile, heaviest at the second. It settles on the ground too */
  snowfall?: [from: number, to: number];
  looks?: Record<string, Look>;
  winds?: Wind[];
  /** you come back to the last one you passed */
  benches?: Point[];
  /** between these tiles the coat is inside out: it opens when you let go. It only changes on the ground */
  insideOut?: [from: number, to: number][];
  /** coat stays shut, no floating */
  noGlide?: boolean;
  signs?: Sign[];
  pictures?: Picture[];
  scenery?: Scenery[];
  traps: Trap[];
  /** line to say, by attempt */
  opening?: Record<number, string>;
}

export interface Input { left: boolean; right: boolean; jump: boolean }
