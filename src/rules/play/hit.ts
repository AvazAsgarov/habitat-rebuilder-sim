/**
 * P-HIT: this robot ran into the other one, or both ran into each other, or it pushed the other one
 * away. All of that counts once in an encounter, which does the work here. Only whoever backs off and
 * rams again pays again.
 */
import { ruleEvent } from '../event';
import type { PlayRule } from './types';

export const hitRule: PlayRule<null> = {
  start: () => null,
  watch: (view, robot, _, { parties }) => {
    const { guiltySince, byPush } = parties[robot.team];
    if (guiltySince !== view.state.time) return null;
    const event = ruleEvent(view, 'P-HIT', robot.team, [], robot.position);
    return byPush ? { ...event, byPush } : event;
  },
};
