import { PLAN, rectToWorld, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { holds } from '../zones';
import type { PlayRule } from './types';

const PLOTS: Record<Team, FloorRect> = {
  blue: rectToWorld(PLAN.bluePlot),
  red: rectToWorld(PLAN.redPlot),
};

type Memory = { rescuing: boolean };

/** P-TOUCH: a rescue starts while the robot is not completely inside its own Starting Plot. */
export const touchRule: PlayRule<Memory> = {
  start: () => ({ rescuing: false }),
  watch(view, robot, memory) {
    const starts = robot.rescueIn !== null && !memory.rescuing;
    memory.rescuing = robot.rescueIn !== null;
    if (!starts || holds(PLOTS[robot.team], robot.footprint)) return null;
    return ruleEvent(view, 'P-TOUCH', robot.team, [], robot.position);
  },
};
