import { MAX_LOOSE } from '../../spec/rules';
import { ruleEvent } from '../event';
import { LASTS_SECONDS } from '../limits';
import { looseOn } from '../places';
import { lasting } from './lasting';
import type { PlayRule } from './types';

/** P-FIELD: more than three loose pieces lie on the team's side for a moment. */
export function looseRule(): PlayRule {
  const starts = lasting(LASTS_SECONDS);
  let allowed: readonly number[] = [];
  return (view, robot, { parties }) => {
    const loose = looseOn(view, robot.team, parties[robot.team].gifts.given);
    const tooMany = loose.length > MAX_LOOSE;
    if (!tooMany) allowed = loose;
    if (!starts(tooMany, view.state.time)) return null;
    // Show the piece that was one too many.
    const extra = loose.find((id) => !allowed.includes(id)) ?? loose[0]!;
    return ruleEvent(view, 'P-FIELD', robot.team, loose, view.piece(extra).position);
  };
}
