import { MAX_CARRIED } from '../../spec/rules';
import { ruleEvent } from '../event';
import { heldBy } from '../hands';
import { LASTS_SECONDS } from '../limits';
import { lasting } from './lasting';
import type { PlayRule } from './types';

/** P-CARRY: more than three pieces are held for a moment. */
export function carryRule(): PlayRule {
  const starts = lasting(LASTS_SECONDS);
  return (view, robot) => {
    const held = heldBy(view, robot.team);
    if (!starts(held.size > MAX_CARRIED, view.state.time)) return null;
    return ruleEvent(view, 'P-CARRY', robot.team, [...held], robot.toolPoint);
  };
}
