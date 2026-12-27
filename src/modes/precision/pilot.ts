import { Autopilot, type Accuracy } from '../../control/autopilot';
import { getRobot } from '../../robots';
import type { Vec2 } from '../../shared/math';
import type { SessionOptions } from '../types';
import { layoutOf } from './layout';

/**
 * Time earns nothing here, so even the exact driver waits before each key until the robot really
 * stands, in seconds.
 */
const STANDS_STILL = 0.3;

/** An automatic driver for this drill. It aims at the best spot, or so many metres beside it. */
export function precisionPilot(
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  accuracy: Accuracy,
  [x, z]: Vec2 = [0, 0],
): Autopilot {
  const { container, best } = layoutOf({ team, seed });
  const place = { container, x: best[0] + x, z: best[1] + z };
  const pause = Math.max(accuracy.pause, STANDS_STILL);
  return new Autopilot(getRobot(robotId), team, {
    ...accuracy,
    pause,
    seed,
    pace,
    places: [place],
  });
}
