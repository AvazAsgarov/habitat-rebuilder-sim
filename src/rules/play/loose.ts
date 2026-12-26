import { MAX_LOOSE } from '../../spec/rules';
import { ruleEvent } from '../event';
import { LOOSE_LASTS_SECONDS } from '../limits';
import { looseOn } from '../places';
import { inOrder, type Arrivals } from './arrivals';
import { hasLasted, notYet, type Lasting } from './lasting';
import type { PlayRule } from './types';

type Memory = { readonly tooMany: Lasting; readonly arrivals: Arrivals };

/** P-FIELD: more than three loose pieces lie on the team's side for a whole second. */
export const looseRule: PlayRule<Memory> = {
  start: () => ({ tooMany: notYet(), arrivals: [] }),
  watch(view, robot, memory, { parties }) {
    const { time } = view.state;
    const now = looseOn(view, robot.team, parties[robot.team].gifts.given);
    const loose = inOrder(memory.arrivals, now, time);
    if (!hasLasted(memory.tooMany, LOOSE_LASTS_SECONDS, time, loose.length > MAX_LOOSE))
      return null;
    // Show the piece that was one too many.
    return ruleEvent(view, 'P-FIELD', robot.team, loose, view.piece(loose.at(-1)!).position);
  },
};
