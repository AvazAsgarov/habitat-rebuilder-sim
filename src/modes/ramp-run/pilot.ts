import { Courier, type Leg, type Skill } from '../../control/autopilot';
import { getRobot } from '../../robots';
import type { SessionOptions } from '../types';
import { courseOf, outwards, startPoseOf } from './course';

/** The robot turns about its front axle, and that goes this far beyond its middle, in metres. */
const FRONT_AXLE = 0.14;
const BEYOND = 0.05;
/** In the middle of the planting area, and far enough from the wall to turn. */
const TURN_Z = -0.75;
const FROM_WALL = 1.3;

/**
 * An automatic driver for this drill: in straight lines and backwards on the way home, as robots
 * drive in a match. `skipTurn` cuts the course.
 */
export function rampRunPilot(
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  skill: Skill,
  { skipTurn = false } = {},
): Courier {
  const side = outwards(team);
  const { start, turn } = courseOf(team);
  const lane = startPoseOf(team).x;
  const way: Leg[] = [
    { to: [lane, TURN_Z], backwards: false },
    { to: [turn.from[0] - side * (FRONT_AXLE + BEYOND), TURN_Z], backwards: false },
    { to: [side * FROM_WALL, TURN_Z], backwards: true },
    { to: [side * FROM_WALL, start.from[1] + BEYOND], backwards: true },
  ];
  return new Courier(getRobot(robotId), team, skipTurn ? [way[0]!, way[3]!] : way, {
    ...skill,
    seed,
    pace,
  });
}
