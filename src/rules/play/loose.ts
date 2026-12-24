import { MAX_LOOSE } from '../../spec/rules';
import { ruleEvent } from '../event';
import { LASTS_SECONDS } from '../limits';
import { looseOn } from '../places';
import { hasLasted, notYet, type Lasting } from './lasting';
import type { PlayRule } from './types';

type Memory = {
  readonly tooMany: Lasting;
  /** The loose pieces when there were last few enough of them. */
  allowed: readonly number[];
};

/** P-FIELD: more than three loose pieces lie on the team's side for a moment. */
export const looseRule: PlayRule<Memory> = {
  start: () => ({ tooMany: notYet(), allowed: [] }),
  watch(view, robot, memory, { parties }) {
    const loose = looseOn(view, robot.team, parties[robot.team].gifts.given);
    const tooMany = loose.length > MAX_LOOSE;
    if (!tooMany) memory.allowed = loose;
    if (!hasLasted(memory.tooMany, LASTS_SECONDS, view.state.time, tooMany)) return null;
    // Show the piece that was one too many.
    const extra = loose.find((id) => !memory.allowed.includes(id)) ?? loose[0]!;
    return ruleEvent(view, 'P-FIELD', robot.team, loose, view.piece(extra).position);
  },
};
