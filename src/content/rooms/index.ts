import type { RoomDef } from '../../core/types.ts';
import { easyWay, everyTrick, firstStep, runaway, shyGap } from './funhouse.ts';
import { bigWheel, coldWind, nobody, theWatch, words } from './bigwheel.ts';
import { again, ducks, lake, oldBulbs, wrongBalloons } from './midway.ts';
import { ana, emptyWheel, lost, underSnow, whatsLeft } from './offseason.ts';
import { goodWords, gotYou, lastStep, oneMoreRide, whoIsThat } from './visiting.ts';

/** Play order. */
export const ROOMS: RoomDef[] = [
  firstStep, shyGap, runaway, easyWay, everyTrick,
  again, ducks, lake, oldBulbs, wrongBalloons,
  coldWind, theWatch, words, bigWheel, nobody,
  whatsLeft, ana, underSnow, emptyWheel, lost,
  gotYou, goodWords, whoIsThat, oneMoreRide, lastStep,
];
export const CHAPTERS: Record<number, { number: string; name: string }> = {
  1: { number: 'Chapter One', name: 'The Funhouse' },
  2: { number: 'Chapter Two', name: 'The Midway' },
  3: { number: 'Chapter Three', name: 'The Big Wheel' },
  4: { number: 'Chapter Four', name: 'Off Season' },
  5: { number: 'Chapter Five', name: 'Visiting Hours' },
};
