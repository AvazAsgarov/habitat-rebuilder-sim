/** What a robot leans on or hangs on. */
import type { BodyRef, RobotState, WorldState } from '../../sim/types';

/** The way that a robot has to drive to get off a piece. */
export type WayOff = 'back' | 'forward';

const isPart = (ref: BodyRef, { team }: RobotState): boolean => ref.startsWith(`robot:${team}:`);

/** Everything that touches the robot, except the mat. */
export const touching = ({ contacts }: WorldState, robot: RobotState): BodyRef[] =>
  contacts
    .filter(({ a, b }) => isPart(a, robot) !== isPart(b, robot))
    .map(({ a, b }) => (isPart(a, robot) ? b : a))
    .filter((ref) => ref !== 'mat');
