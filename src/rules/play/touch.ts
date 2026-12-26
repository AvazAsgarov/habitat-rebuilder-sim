import type { RobotState } from '../../sim/types';
import { PLAN, rectToWorld, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { holds } from '../zones';
import type { PlayRule } from './types';

const PLOTS: Record<Team, FloorRect> = {
  blue: rectToWorld(PLAN.bluePlot),
  red: rectToWorld(PLAN.redPlot),
};

/** The team may touch its robot for nothing while it is completely inside its own Starting Plot. */
export const isTouchFree = ({ team, footprint }: RobotState): boolean =>
  holds(PLOTS[team], footprint);

type Memory = { rescuing: boolean };

/** P-TOUCH: a rescue starts where the team may not touch the robot. */
export const touchRule: PlayRule<Memory> = {
  start: () => ({ rescuing: false }),
  watch(view, robot, memory) {
    const starts = robot.rescueIn !== null && !memory.rescuing;
    memory.rescuing = robot.rescueIn !== null;
    if (!starts || isTouchFree(robot)) return null;
    return ruleEvent(view, 'P-TOUCH', robot.team, [], robot.position);
  },
};
