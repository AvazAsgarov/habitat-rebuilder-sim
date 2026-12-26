import { ruleEvent } from '../event';
import { hasPushed } from './encounter';
import type { PlayRule } from './types';

/**
 * P-HIT: this robot ran into the other one, or both ran into each other, or it pushed the other one
 * away. All of that counts once in an encounter, which does the work here. Whoever backs off and rams
 * again begins a new one.
 */
export const hitRule: PlayRule<null> = {
  start: () => null,
  watch: (view, robot, _, encounter) => {
    if (encounter.parties[robot.team].guiltySince !== view.state.time) return null;
    const event = ruleEvent(view, 'P-HIT', robot.team, [], robot.position);
    return hasPushed(encounter, robot.team) ? { ...event, byPush: true } : event;
  },
};
