/** Rooms are data. Positions and sizes in room files are in tiles; delays are in seconds. */
export interface Rect { x: number; y: number; w: number; h: number }

export type Trigger =
  | { enter: Rect }        // player overlaps the area
  | { landOn: string }     // player is standing on a block
  /** Standing perfectly still for this many seconds. */
  | { still: number }
  | { after: number };     // seconds since the attempt began

export type Action = { delay?: number } & (
  | { do: 'drop'; block: string }
  | { do: 'move'; block: string; dx: number; dy: number; secs: number }
  /** Like `move`, but measured from the block's first place, so it is safe to repeat. */
  | { do: 'send'; block: string; dx: number; dy: number; secs: number }
  | { do: 'show'; block: string }
  | { do: 'hide'; block: string }
  | { do: 'spring'; block: string; vy: number }
  | { do: 'shove'; vx: number; vy: number; lock: number }
  | { do: 'balloon'; x: number; y: number; secs: number }
  /** From now on the player stays where they are, on this block: a scene is about to begin. */
  | { do: 'stay'; block: string }
  /** Ends the room without the balloon, as soon as the player is standing on something. */
  | { do: 'finish' }
  | { do: 'sign'; sign: string; text: string }
  /** `wait` lets the line before it finish first. */
  | { do: 'say'; line: string; wait?: boolean }
  | { do: 'hint'; text: string }
);

export interface Trap {
  when: Trigger;
  /** Limits the trap to certain attempts. The first attempt is 0. */
  attempts?: { min?: number; max?: number };
  /** Fires again after this many seconds, once the player has let go of the trigger. Anything needed to go on must repeat. */
  repeat?: number;
  /** Only fires while this block is resting away from its first place, without the player on it. */
  away?: string;
  actions: Action[];
}

/** Endless back-and-forth motion. `arc` dips the middle of the path, like a swing. */
export interface Loop { block: string; dx: number; dy: number; secs: number; phase?: number; arc?: number }
/** Rising steam. It lifts a player whose coat is open. */
export interface Wind extends Rect { speed?: number }
/** A row of blocks that travels one way and starts again, like a shooting gallery. Speed is in tiles per second. */
export interface Belt { blocks: string[]; from: number; to: number; speed: number }
/** A block that goes out and comes back. It never goes out near a lantern. */
export interface Blink { block: string; on: number; off: number; phase?: number }
/** A block carried round a point, like a gondola or the hand of a watch. Centre and radius are in tiles. */
export interface Orbit { block: string; x: number; y: number; r: number; secs: number; phase?: number }
/** Wind along the ground that comes and goes. It takes hold of an open coat. */
export interface Gust { dir: 1 | -1; on: number; off: number }
export type Look = 'duck' | 'horse' | 'boat' | 'gondola';
export interface Point { x: number; y: number }

export interface Prop { id: string; look: 'glove'; x: number; y: number; w: number; h: number; flip?: boolean }
/** A child's drawing or a poster on a post. It grows when the player stands near. */
export interface Picture extends Point { id: 'poster' | 'build' | 'wheel' | 'fish' | 'hat' | 'torn' | 'outline' | 'new' | 'nameless' }
export interface Sign { id: string; x: number; y: number; text: string }

export interface RoomDef {
  id: string;
  chapter: number;
  /**
   * Bottom-aligned map, one or more 32-tile screens wide. `#` solid, `.` empty, `P` start, `B` balloon.
   * Each lowercase letter is one rectangular block that traps can control.
   */
  map: string[];
  height?: number;
  hidden?: string[];
  springs?: string[];
  props?: Prop[];
  loops?: Loop[];
  belts?: Belt[];
  blinks?: Blink[];
  /** Row where still water begins. It reflects what is really there. */
  water?: number;
  /** Between these tiles the water goes still, and shows the two of them as they really are. See Reflection.ts. */
  stillWater?: [from: number, to: number];
  /** Solid blocks that can only be seen in the water. */
  unseen?: string[];
  /** Blocks that look solid but are not. They have no reflection. */
  unreal?: string[];
  /** Balloons that are not yours. They pop, throw you upward, and come back. */
  decoys?: Point[];
  orbits?: Orbit[];
  gust?: Gust;
  /** Words written on blocks. */
  words?: Record<string, string>;
  /** Unseen blocks are given away by the snow that settles on them. */
  snow?: boolean;
  /** Things further than this many tiles from the player or a lantern cannot be seen. */
  fog?: number;
  /** A tall room where a long drop costs height. The assist option can catch the player. */
  climb?: boolean;
  /** Somebody is with the player and will not let them fall. */
  companion?: boolean;
  /** No voice, no music and no balloon light. */
  quiet?: boolean;
  /** Walking on for ever leads back to the same place. There is no balloon here. */
  endless?: boolean;
  /** 0 is dusk, 1 is night. */
  dark?: number;
  /** Time passing on a long walk, as `[tile, dark]` pairs from left to right. */
  hours?: [x: number, dark: number][];
  /** Snow begins at the first tile and is heaviest from the second. */
  snowfall?: [from: number, to: number];
  looks?: Record<string, Look>;
  winds?: Wind[];
  /** Benches are resting places: after a fall, the player returns to the last one they passed. */
  benches?: Point[];
  /** The coat cannot be used to float here. */
  noGlide?: boolean;
  signs?: Sign[];
  pictures?: Picture[];
  traps: Trap[];
  /** Caption shown as an attempt begins, keyed by attempt number. */
  opening?: Record<number, string>;
}

export interface Input { left: boolean; right: boolean; jump: boolean }
