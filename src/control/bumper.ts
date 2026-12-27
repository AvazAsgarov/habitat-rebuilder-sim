/** Where the bumper is, seen from a robot. */
import type { RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';

/** True while any part of it is above the bumper. */
export const isOnBumper = ({ footprint }: Pick<RobotState, 'footprint'>): boolean => {
  const places = footprint.map(([, z]) => z - BUMPER.centerZ);
  return Math.min(...places) < BUMPER.width / 2 && Math.max(...places) > -BUMPER.width / 2;
};
