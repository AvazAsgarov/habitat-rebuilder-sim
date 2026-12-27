/**
 * P-CARRY: more than three pieces are held for a moment. It counts again only after the robot has
 * let go of enough of them: scraping over the bumper with the same load is not a new mistake.
 */
import { MAX_CARRIED } from '../../spec/rules';
import { ruleEvent } from '../event';
import { graspedBy, heldBy } from '../hands';
import { CARRY_LASTS_SECONDS } from '../limits';
import { inOrder, type Arrivals } from './arrivals';
import { hasLasted, notYet, type Lasting } from './lasting';
import type { PlayRule } from './types';

type Memory = { readonly tooMany: Lasting; readonly arrivals: Arrivals };

export const carryRule: PlayRule<Memory> = {
  start: () => ({ tooMany: notYet(), arrivals: [] }),
  watch(view, robot, memory) {
    const { time } = view.state;
    const held = heldBy(view, robot.team);
    const grasped = inOrder(memory.arrivals, graspedBy(view, robot.team), time);
    const tooMany = held.size > MAX_CARRIED;
    const stillHas = grasped.length > MAX_CARRIED;
    if (!hasLasted(memory.tooMany, CARRY_LASTS_SECONDS, time, tooMany, stillHas)) return null;
    const pieces = grasped.filter((id) => held.has(id));
    return ruleEvent(view, 'P-CARRY', robot.team, pieces, robot.toolPoint);
  },
};
