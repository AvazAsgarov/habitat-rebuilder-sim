import { ruleEvent } from '../event';
import type { PlayRule } from './types';

/**
 * P-HIT: this robot ran into the other one, or both ran into each other, or it pushed the other one
 * away. All of that counts once in an encounter, which does the work here. Whoever backs off and rams
 * again begins a new one.
 */
export const hitRule: PlayRule<null> = {
  start: () => null,
  watch: (view, robot, _, { parties }) =>
    parties[robot.team].guiltySince === view.state.time
      ? ruleEvent(view, 'P-HIT', robot.team, [], robot.position)
      : null,
};
