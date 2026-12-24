import { MAX_CARRIED } from '../../spec/rules';
import { ruleEvent } from '../event';
import { graspedBy, heldBy } from '../hands';
import { LASTS_SECONDS } from '../limits';
import { lasting } from './lasting';
import type { PlayRule } from './types';

/**
 * P-CARRY: more than three pieces are held for a moment. It counts again only after the robot has
 * let go of enough of them: scraping over the bumper with the same load is not a new mistake.
 */
export function carryRule(): PlayRule {
  const starts = lasting(LASTS_SECONDS);
  return (view, robot) => {
    const held = heldBy(view, robot.team);
    const stillHas = graspedBy(view, robot.team).size > MAX_CARRIED;
    if (!starts(held.size > MAX_CARRIED, view.state.time, stillHas)) return null;
    return ruleEvent(view, 'P-CARRY', robot.team, [...held], robot.toolPoint);
  };
}
