import { Courier, type Leg, type Skill } from '../../control/autopilot';
import { getRobot } from '../../robots';
import type { SessionOptions } from '../types';
import { courseOf, startPoseOf } from './course';

/** The robot turns about its front axle, and that goes this far beyond its middle, in metres. */
const FRONT_AXLE = 0.14;
const BEYOND = 0.05;
const TOO_SHORT = 0.15;

/**
 * An automatic driver for this drill, in straight lines: over the bumper, half a turn on the spot, and
 * home. `backwards`: it comes home backwards and turns round there. `skipTurn` cuts the course: it stops
 * before the turn line and backs away from it.
 */
export function rampRunPilot(
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  skill: Skill,
  { backwards = false, skipTurn = false } = {},
): Courier {
  const { start, turn } = courseOf(team);
  const lane = startPoseOf(team).x;
  const farthest = turn.from[1] + (skipTurn ? TOO_SHORT : -(FRONT_AXLE + BEYOND));
  const home = start.from[1] + BEYOND + (backwards ? -FRONT_AXLE : FRONT_AXLE);
  const way: Leg[] = [
    { to: [lane, farthest], backwards: false },
    { to: [lane, home], backwards: backwards || skipTurn },
    ...(backwards ? [{ to: [lane, home + 1], backwards: false } as const] : []),
  ];
  return new Courier(getRobot(robotId), team, way, { ...skill, seed, pace });
}
