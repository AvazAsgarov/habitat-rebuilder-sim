/** When the match display changes its look. */
import type { WayOff } from '../../control';
import type { AssistLevel } from '../../control/types';
import { MAX_CARRIED, MAX_LOOSE, RULES } from '../../spec/rules';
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

export const carriedLook = (count: number): CounterLook => look(count, MAX_CARRIED, 'Full');

/** Near the end every loose piece is about to cost points, so the counter says how many. */
export function looseLook(count: number, final: boolean): CounterLook {
  const now = look(count, MAX_LOOSE, 'Limit');
  if (!final || count === 0) return now;
  return {
    state: now.state === 'over' ? 'over' : 'full',
    text: formatPoints(count * RULES['P-LOOSE'].points),
  };
}

const rescuePrice = (isFree: boolean): string =>
  isFree ? 'free here' : formatPoints(RULES['P-TOUCH'].points);

/** For one of two people who has only tapped the key, or not held it for long enough yet. */
export const rescueHint = (isFree: boolean): string => `Hold for a rescue, ${rescuePrice(isFree)}`;

/**
 * What frees a robot that hangs on a fallen cone. The rescue comes last, because it costs points. In
 * a drill nobody counts points, and a rescue can only spoil the run: a new one is the better way out.
 */
export const coneHint = (
  way: WayOff,
  isDrill: boolean,
  keys: KeySigns = ALONE,
  isFree = false,
): string => {
  const lastWay = isDrill
    ? `Start again with ${pageKey('back')}.`
    : `${keys.rescue.long} (${rescuePrice(isFree)}).`;
  return `On a cone? Drive ${way}. Still stuck? ${lastWay}`;
};

/** What gets a robot over the bumper whose hand is in the way. On Hard there are no ready positions. */
export const handHint = (level: AssistLevel, keys: KeySigns = ALONE): string => {
  const up = keys.of(level === 'hard' ? 'arm-up' : 'pose:carry');
  return `The hand is too low for the bumper. Lift it with ${inWords(up)}.`;
};

/** What frees a robot that pieces hold. The other hints know their reason, this one does not. */
export const holdHint = (way: WayOff, keys: KeySigns = ALONE): string =>
  `Something holds the robot. Drive ${way} with ${inWords(keys.of(way))}.`;
