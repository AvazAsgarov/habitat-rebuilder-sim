/** When the match display changes its look. */
import type { WayOff } from '../../control';
import { LAST_RESCUE } from '../../control/repair';
import type { AssistLevel } from '../../control/types';
import { MAX_CARRIED, MAX_LOOSE, RULES, type EndPenaltyId } from '../../spec/rules';
import type { Driving } from './damage';
import { formatPoints } from './format';
import { ALONE, inWords, pageKey, type KeySigns } from './key-names';

/** The clock stands out for this many seconds before the end. */
export const FINAL_SECONDS = 30;

export const isFinalStretch = (remaining: number | null): boolean =>
  remaining !== null && remaining <= FINAL_SECONDS;

/** calm: room left. full: the next piece breaks the rule. over: the rule is broken. */
export type CounterState = 'calm' | 'full' | 'over';

export interface CounterLook {
  readonly state: CounterState;
  readonly text: string;
}

function look(count: number, limit: number, full: string): CounterLook {
  if (count > limit) return { state: 'over', text: 'Too many' };
  return count === limit
    ? { state: 'full', text: full }
    : { state: 'calm', text: `${count} of ${limit}` };
}

/** Near the end every loose piece is about to cost points, so the counter says how many. */
function lookAtEnd(now: CounterLook, count: number, rule: EndPenaltyId): CounterLook {
  if (count === 0) return now;
  const text = formatPoints(count * RULES[rule].points);
  return { state: now.state === 'over' ? 'over' : 'full', text };
}

export function looseLook(count: number, final: boolean): CounterLook {
  const now = look(count, MAX_LOOSE, 'Limit');
  return final ? lookAtEnd(now, count, 'P-LOOSE') : now;
}

/** What the robot still holds at 0:00 costs as much. `final` is false where it costs nothing. */
export function carriedLook(count: number, final: boolean): CounterLook {
  const now = look(count, MAX_CARRIED, 'Full');
  return final ? lookAtEnd(now, count, 'P-HELD') : now;
}

const rescuePrice = (isFree: boolean): string =>
  isFree ? 'free here' : formatPoints(RULES['P-TOUCH'].points);

/** For one of two people who has only tapped the key, or not held it for long enough yet. */
export const rescueHint = (isFree: boolean): string => `Hold for a rescue, ${rescuePrice(isFree)}`;

/** In a drill nobody counts points, and a rescue can only spoil the run: a new one is better. */
const AGAIN = `Start again with ${pageKey('back')}.`;

/** What frees a robot that hangs on a fallen cone. The rescue comes last, because it costs points. */
export const coneHint = (
  way: WayOff,
  isDrill: boolean,
  keys: KeySigns = ALONE,
  isFree = false,
): string => {
  const lastWay = isDrill ? AGAIN : `${keys.rescue.long} (${rescuePrice(isFree)}).`;
  return `On a cone? Drive ${way}. Still stuck? ${lastWay}`;
};

/**
 * What helps a robot on its back or side. Nothing but a rescue does. So close to the end that a rescue
 * costs more than the robot can still earn, the hint does not ask for one.
 */
export const fallenHint = (
  { remaining, isRescueFree }: Pick<Driving, 'remaining' | 'isRescueFree'>,
  isDrill: boolean,
  keys: KeySigns = ALONE,
): string => {
  const isLate = !isRescueFree && remaining !== null && remaining < LAST_RESCUE;
  const lift = `${keys.rescue.long} to lift it up (${rescuePrice(isRescueFree)}).`;
  return `Your robot has fallen over. ${isDrill ? AGAIN : isLate ? 'Too late for a rescue.' : lift}`;
};

/** The key that lifts the hand. On Hard there are no ready positions. */
const lift = (level: AssistLevel, keys: KeySigns): string =>
  `Lift it with ${inWords(keys.of(level === 'hard' ? 'arm-up' : 'pose:carry'))}.`;

/** What gets a robot over the bumper whose hand is in the way. */
export const handHint = (level: AssistLevel, keys: KeySigns = ALONE): string =>
  `The hand is too low for the bumper. ${lift(level, keys)}`;

/** What gets a robot away from a container that holds its hand. */
export const containerHint = (level: AssistLevel, keys: KeySigns = ALONE): string =>
  `The hand is still in the container. ${lift(level, keys)}`;

/** What frees a robot that pieces hold. The other hints know their reason, this one does not. */
export const holdHint = (way: WayOff, keys: KeySigns = ALONE): string =>
  `Something holds the robot. Drive ${way} with ${inWords(keys.of(way))}.`;
