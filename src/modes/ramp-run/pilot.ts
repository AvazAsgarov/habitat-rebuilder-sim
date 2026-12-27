import { Courier, type Leg, type Accuracy } from '../../control/autopilot';
import { getRobot } from '../../robots';
import { degrees } from '../../spec/units';
import type { SessionOptions } from '../types';
import { courseOf, startPoseOf } from './course';

/** The robot turns about its front axle, and that goes this far beyond its middle, in metres. */
const FRONT_AXLE = 0.14;
const BEYOND = 0.05;
const TOO_SHORT = 0.15;
/** Who never stops to think does not stop at the end of the turn either. It drives off this early. */
const ROLLING = degrees(45);

/**
 * An automatic driver for this drill: over the bumper, half a turn, and home. The exact driver ends the
 * turn while it drives off already. `backwards`: it comes home backwards and turns round there. `skipTurn` cuts the course: it stops
 * before the turn line and backs away from it.
 */
export function rampRunPilot(
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  accuracy: Accuracy,
  { backwards = false, skipTurn = false } = {},
): Courier {
  const { start, turn } = courseOf(team);
  const lane = startPoseOf(team).x;
  const farthest = turn.from[1] + (skipTurn ? TOO_SHORT : -(FRONT_AXLE + BEYOND));
  const home = start.from[1] + BEYOND + (backwards ? -FRONT_AXLE : FRONT_AXLE);
  const isFluent = accuracy.pause === 0 && !backwards && !skipTurn;
  const way: Leg[] = [
    { to: [lane, farthest], backwards: false },
    { to: [lane, home], backwards: backwards || skipTurn, ...(isFluent && { rolling: ROLLING }) },
    ...(backwards ? [{ to: [lane, home + 1], backwards: false } as const] : []),
  ];
  return new Courier(getRobot(robotId), team, way, { ...accuracy, seed, pace });
}
