/** What two robots do to each other when they meet, and whose drive does the work. */
import { rotate, type Vec2, type Vec3 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { ROLLS_ON, TURNS_ABOUT } from '../limits';
import type { StateView } from '../state-view';

export const opponentOf = (view: StateView, robot: RobotState): RobotState | undefined =>
  view.state.robots.find((candidate) => candidate.team !== robot.team);

/** When the drive last worked in each direction, in match seconds. */
export type DriveTimes = { [way in 'ahead' | 'back' | 'left' | 'right']?: number };

export function noteDrive(times: DriveTimes, { drive }: RobotState, time: number): void {
  if (drive.forward > 0) times.ahead = time;
  if (drive.forward < 0) times.back = time;
  if (drive.turn > 0) times.left = time;
  if (drive.turn < 0) times.right = time;
}

export const drivesNow = ({ drive }: RobotState): boolean =>
  drive.forward !== 0 || drive.turn !== 0;

/** The drive works, or the robot still rolls on from it. */
export const isDriven = (times: DriveTimes, time: number): boolean =>
  Object.values(times).some((last) => time - last < ROLLS_ON);

const NOT_MOVED: Vec2 = [0, 0];

/**
 * The part of a robot's speed that its own drive does not explain, along x and z in m/s. It is zero
 * unless it is the larger part: the robot is parked and moves, or moves against its drive.
 */
export function strayMotion(
  { rotation, velocity, yawRate }: RobotState,
  times: DriveTimes,
  time: number,
): Vec2 {
  const worked = (way: keyof DriveTimes): boolean => time - (times[way] ?? -Infinity) < ROLLS_ON;
  const [aheadX, , aheadZ] = rotate(rotation, [1, 0, 0]);
  const forward = velocity[0] * aheadX + velocity[2] * aheadZ;
  const side = velocity[0] * aheadZ - velocity[2] * aheadX;
  const ownForward = worked(forward > 0 ? 'ahead' : 'back') ? forward : 0;
  // A robot turns about its front axle, so its middle swings sideways.
  const swing = worked(yawRate > 0 ? 'left' : 'right') ? Math.abs(yawRate) * TURNS_ABOUT : 0;
  const ownSide = Math.min(Math.abs(side), swing) * Math.sign(side);
  if (Math.hypot(forward - ownForward, side - ownSide) <= Math.hypot(ownForward, ownSide)) {
    return NOT_MOVED;
  }
  return [
    velocity[0] - ownForward * aheadX - ownSide * aheadZ,
    velocity[2] - ownForward * aheadZ + ownSide * aheadX,
  ];
}

/** The speed at which `other` moves this robot: the two touch and the other one's drive works. */
export const movedBy = (
  view: StateView,
  other: RobotState,
  robot: RobotState,
  times: DriveTimes,
): Vec2 =>
  view.robotsTouch && drivesNow(other) ? strayMotion(robot, times, view.state.time) : NOT_MOVED;

export type Motion = Pick<RobotState, 'position' | 'velocity' | 'yawRate'>;

const flat = ([x, , z]: Vec3): Vec2 => [x, z];
const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The claw that touches, or else the corner of a drivetrain that is nearest to the other robot. */
function meetingPoint(view: StateView, robot: RobotState, other: RobotState): Vec2 {
  if (view.reaching.has(robot.team)) return flat(robot.toolPoint);
  if (view.reaching.has(other.team)) return flat(other.toolPoint);
  const [here, there] = [flat(robot.position), flat(other.position)];
  const nearest = (corners: readonly Vec2[], to: Vec2): Vec2 =>
    corners.reduce((best, next) => (distance(next, to) < distance(best, to) ? next : best));
  const [own, theirs] = [nearest(robot.footprint, there), nearest(other.footprint, here)];
  return distance(own, there) < distance(theirs, here) ? own : theirs;
}

/**
 * How fast two robots bring the place where they touch towards each other, in m/s, each with its
 * share; negative means away. Driving and turning both count, so a claw that swings round has speed
 * although the middle of its robot stands still.
 */
export function closing(
  view: StateView,
  robot: RobotState,
  other: RobotState,
  ownMotion: Motion,
  theirMotion: Motion,
): { own: number; theirs: number } {
  const at = meetingPoint(view, robot, other);
  const x = other.position[0] - robot.position[0];
  const z = other.position[2] - robot.position[2];
  const between = Math.hypot(x, z) || 1;
  const along = ({ position, velocity, yawRate }: Motion): number =>
    ((velocity[0] + yawRate * (at[1] - position[2])) * x +
      (velocity[2] - yawRate * (at[0] - position[0])) * z) /
    between;
  return { own: along(ownMotion), theirs: -along(theirMotion) };
}
