import { PLAN, rectToWorld, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { holds } from '../zones';
import type { PlayRule } from './types';

const PLOTS: Record<Team, FloorRect> = {
  blue: rectToWorld(PLAN.bluePlot),
  red: rectToWorld(PLAN.redPlot),
};

/** P-TOUCH: a rescue starts while the robot is not completely inside its own Starting Plot. */
export function touchRule(): PlayRule {
  let rescuing = false;
  return (view, robot) => {
    const starts = robot.rescueIn !== null && !rescuing;
    rescuing = robot.rescueIn !== null;
    if (!starts || holds(PLOTS[robot.team], robot.footprint)) return null;
    return ruleEvent(view, 'P-TOUCH', robot.team, [], robot.position);
  };
}
