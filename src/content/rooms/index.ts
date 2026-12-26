import type { RoomDef } from '../../core/types.ts';
import { readTime } from '../../ui/captions.ts';
import { KEEP, type LineId } from '../story.ts';
import { drums, easyWay, everyTrick, firstStep, runaway, shyGap } from './funhouse.ts';
import { bigWheel, coldWind, nobody, theWatch, words } from './bigwheel.ts';
import { again, byHeart, ducks, lake, oldBulbs, wrongBalloons, wrongDrums } from './midway.ts';
import { ana, emptyWheel, insideOut, lost, underSnow, whatsLeft } from './offseason.ts';
import { goodWords, gotYou, lastStep, oneMoreRide, whoIsThat } from './visiting.ts';

// In play order. Saves keep the number, so if you add a room, move them along in save.ts.
// long enough to take a line in, not so long that a whole room goes by without a surprise
const hush = Object.fromEntries([...KEEP].map((id) => [id, readTime(id as LineId) * 0.6]));
export const ROOMS: RoomDef[] = [
  firstStep, shyGap, runaway, easyWay, drums, everyTrick,
  again, ducks, lake, oldBulbs, byHeart, wrongDrums, wrongBalloons,
  coldWind, theWatch, words, bigWheel, nobody,
  whatsLeft, ana, underSnow, insideOut, emptyWheel, lost,
  gotYou, goodWords, whoIsThat, oneMoreRide, lastStep,
].map((r) => ({ ...r, hush }));
export const CHAPTERS: Record<number, { number: string; name: string }> = {
  1: { number: 'Chapter One', name: 'The Funhouse' },
  2: { number: 'Chapter Two', name: 'The Midway' },
  3: { number: 'Chapter Three', name: 'The Big Wheel' },
  4: { number: 'Chapter Four', name: 'Off Season' },
  5: { number: 'Chapter Five', name: 'Visiting Hours' },
};
