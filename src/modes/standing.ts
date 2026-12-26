import { length } from '../shared/math';
import type { RobotState } from '../sim/types';

/** Slower than this a robot stands, in m/s and rad/s. */
const STANDS = { speed: 0.05, rate: 0.2 } as const;

/** Its wheels do nothing. The arm may still move. */
export const isStanding = ({ velocity, yawRate }: RobotState): boolean =>
  length(velocity) < STANDS.speed && Math.abs(yawRate) < STANDS.rate;
