/**
 * Why one robot built more trees than the other, in one sentence, from how both of them worked. The
 * score already says how many trees each has, and a student needs to know what to do about it.
 */
import type { Pace } from '../../control/types';
import type { Work } from '../../modes/work';
import { PACES } from '../../progress';
import { PIECES_PER_TREE } from '../../spec/rules';
import { formatCount } from './format';
import { PACE_NAMES } from './names';

/** What one robot did. */
export interface Worker {
  readonly work: Work;
  readonly trees: number;
  readonly pace: Pace;
}

export interface Reason {
  readonly kind:
    /** Nothing came over the bumper. */
    | 'nothing'
    /** It brought enough, but the pieces are in no tree. */
    | 'lost'
    /** The other one brought more at a time. */
    | 'load'
    /** It stood still. */
    | 'stood'
    /** It drove at a slower robot speed. */
    | 'speed'
    /** Its trips took longer for no reason that can be measured. */
    | 'trips';
  readonly text: string;
}

/** Trips that differ by less than this are about as fast, in seconds. */
const SAME_TRIP = 2;
/** Such a part of the time that a trip took longer is what made it longer. */
const MOST = 1 / 2;

const secondsPer = (trips: number, seconds: number): number => (trips > 0 ? seconds / trips : 0);
const loadOf = ({ trips, pieces }: Work): number => (trips > 0 ? Math.round(pieces / trips) : 0);

/** Null when the bot has not more trees, or when nothing here explains them. */
export function whyFewerTrees(own: Worker, bot: Worker): Reason | null {
  if (bot.trees <= own.trees) return null;
  if (own.work.trips === 0) {
    const text = `You brought no piece over the bumper, the bot ${bot.work.pieces}.`;
    return { kind: 'nothing', text };
  }
  const brought = formatCount(own.work.pieces, 'piece');
  if (Math.floor(own.work.pieces / PIECES_PER_TREE) >= bot.trees) {
    const used = own.trees * PIECES_PER_TREE;
    const text = `You brought ${brought} over the bumper, but only ${used} are in trees.`;
    return { kind: 'lost', text };
  }
  const [load, botLoad] = [loadOf(own.work), loadOf(bot.work)];
  if (botLoad > load) {
    const text = `The bot brought ${formatCount(botLoad, 'piece')} on each trip, you ${load}.`;
    return { kind: 'load', text };
  }
  const trip = secondsPer(own.work.trips, own.work.lastTripAt);
  const botTrip = secondsPer(bot.work.trips, bot.work.lastTripAt);
  const longer = trip - botTrip;
  if (longer < SAME_TRIP) return null;
  const times = `One trip took you ${Math.round(trip)} seconds, the bot only ${Math.round(botTrip)}`;
  const stood =
    secondsPer(own.work.trips, own.work.stood) - secondsPer(bot.work.trips, bot.work.stood);
  if (stood >= MOST * longer) {
    const [mine, its] = [own, bot].map(({ work }) => Math.round(work.stood));
    return { kind: 'stood', text: `${times}: you stood still for ${mine} seconds, it for ${its}.` };
  }
  if (PACES.indexOf(own.pace) < PACES.indexOf(bot.pace)) {
    const [mine, its] = [own, bot].map(({ pace }) => PACE_NAMES[pace]);
    return { kind: 'speed', text: `${times}: it drove at ${its} speed, you at ${mine}.` };
  }
  return { kind: 'trips', text: `${times}.` };
}
