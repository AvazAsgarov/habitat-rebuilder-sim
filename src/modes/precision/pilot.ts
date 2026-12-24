import { Autopilot, type Skill } from '../../control/autopilot';
import { getRobot } from '../../robots';
import type { Vec2 } from '../../shared/math';
import type { SessionOptions } from '../types';
import { layoutOf } from './layout';

/** An automatic driver for this drill. It aims at the best spot, or so many metres beside it. */
export function precisionPilot(
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  skill: Skill,
  [x, z]: Vec2 = [0, 0],
): Autopilot {
  const { container, best } = layoutOf({ team, seed });
  const place = { container, x: best[0] + x, z: best[1] + z };
  return new Autopilot(getRobot(robotId), team, { ...skill, seed, pace, places: [place] });
}
