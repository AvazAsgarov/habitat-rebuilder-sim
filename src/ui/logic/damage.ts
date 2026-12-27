/** What hard hits did to the robot, in a few words. */
import { LAST_RESCUE, needsRepair } from '../../control/repair';
import type { AssistLevel, Pace } from '../../control/types';
import { isChain, lameSides } from '../../sim/robot/chains';
import type { Breakable, Chain, Damage } from '../../sim/types';
import { RULES } from '../../spec/rules';
import { ALONE, type KeySigns } from './key-names';

/** Seconds for which a hard hit without harm is worth a line. */
const HARD_HIT_SHOWN = 2;
/** Seconds for which a line tells that the robot still drives well. */
const DRIVE_ON_SHOWN = 10;

/** As the referee counts it at this place. */
const price = ({ isRescueFree }: Driving): string =>
  isRescueFree ? 'free here' : `${-RULES['P-TOUCH'].points} points`;

/** What decides how much of a missing chain the player feels, and what a repair costs. */
export interface Driving {
  readonly level: AssistLevel;
  readonly pace: Pace;
  /** Seconds left, or null without a clock. */
  readonly remaining: number | null;
  /** The robot is completely inside its own Starting Plot. */
  readonly isRescueFree: boolean;
}

/** What is broken, what the robot can still do, and what helps. Empty when there is nothing to say. */
export function damageNow(
  damage: Damage | undefined,
  driving: Driving,
  keys: KeySigns = ALONE,
): string {
  if (!damage) return '';
  const { broken, hitAgo } = damage;
  const isNew = (seconds: number): boolean => hitAgo !== null && hitAgo < seconds;
  if (broken.length === 0) return isNew(HARD_HIT_SHOWN) ? 'That was hard.' : '';
  if (!needsRepair(broken)) return isNew(DRIVE_ON_SHOWN) ? driveOn(broken, driving, keys) : '';
  const isLate = driving.remaining !== null && driving.remaining < LAST_RESCUE;
  const help = isLate
    ? 'Too late for a repair.'
    : `${keys.rescue.long} to repair it, ${price(driving)}.`;
  return `${trouble(broken)} ${help}`;
}

/** Stays as long as the robot pulls to a side, for when nothing else has to be said. */
export const pullNow = (
  damage: Damage | undefined,
  driving: Driving,
  keys: KeySigns = ALONE,
): string =>
  damage && driving.pace === 'full' && damage.broken.length > 0 && !needsRepair(damage.broken)
    ? driveOn(damage.broken, driving, keys)
    : '';

/** Without the hand, or with a side that no motor turns, nothing more gets built. */
function trouble(broken: readonly Breakable[]): string {
  const count = broken.filter(isChain).length;
  if (broken.includes('hand')) {
    const chains = count === 1 ? 'a chain' : `${count} chains`;
    const what = count === 0 ? 'The hand is' : `The hand and ${chains} are`;
    return `${what} broken: you cannot build.`;
  }
  const [side, other] = lameSides(broken);
  if (other) return 'All chains off: it cannot drive.';
  return `${count === 2 ? `Both ${side}` : count} chains off: it only turns ${side}.`;
}

function driveOn(broken: readonly Breakable[], driving: Driving, keys: KeySigns): string {
  const { level, pace } = driving;
  const chains = broken.filter(isChain);
  const off = chains.length === 1 ? capital(named(chains[0]!)) : `${chains.length} chains`;
  const advice = pace === 'full' ? pullOf(chains, level) : 'You hardly feel it: drive on';
  return `${off} off. ${advice}. Repair: ${keys.rescue.short}, ${price(driving)}.`;
}

/**
 * The wheels behind carry most of the push, so a chain is missed when it is on that end. That side
 * then falls behind: ahead the robot turns to it, backwards it turns the other way. The help of Easy
 * holds it straight along the field, but not on a slanted way.
 */
function pullOf(chains: readonly Chain[], level: AssistLevel): string {
  const fronts = chains.filter((chain) => chain.includes('front')).length;
  const isBackwards = fronts === chains.length;
  const way = isBackwards ? 'Backwards it' : fronts > 0 ? 'It' : 'Forwards it';
  const slanted = `When you drive ${isBackwards ? 'backwards ' : ''}diagonally, it`;
  const when = level === 'easy' ? slanted : way;
  if (chains.length > 1) return `${when} turns to one side. Steer the other way`;
  const isLeft = chains[0]!.startsWith('left') !== isBackwards;
  return `${when} turns ${isLeft ? 'left. Steer right' : 'right. Steer left'}`;
}

/** For the result: how the robot was treated, and what a real team does now. */
export function hitsLine({ hardHits, worn }: Pick<Damage, 'hardHits' | 'worn'>): string {
  if (hardHits === 0) return 'No hard hits. Ready for the next match.';
  const hits = `${hardHits} hard ${hardHits === 1 ? 'hit' : 'hits'}.`;
  const servos = worn.filter((part) => part === 'hand').length;
  // The same chain is tightened once, however often it came off.
  const chains = [...new Set(worn.filter(isChain))];
  const jobs = [
    ...(chains.length === 1 ? [`tighten the ${named(chains[0]!)}`] : []),
    ...(chains.length > 1 ? [`tighten ${chains.length} chains`] : []),
    ...(servos === 1 ? ['change the servo of the hand'] : []),
    ...(servos > 1 ? [`change ${servos} servos`] : []),
  ];
  if (jobs.length === 0) return `${hits} Nothing broke. Check the chains all the same.`;
  return `${hits} Before the next match: ${jobs.join(' and ')}.`;
}

const named = (chain: Chain): string => chain.replaceAll('-', ' ');
const capital = (words: string): string => words[0]!.toUpperCase() + words.slice(1);
