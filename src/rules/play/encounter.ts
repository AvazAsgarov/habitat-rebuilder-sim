/** What two robots do to each other when they meet, and whose drive does the work. */
import { rotate, type Vec2, type Vec3 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { FULL_SPEED, FULL_TURN, ROLLS_ON, SPEEDS_UP, TURNS_ABOUT } from '../limits';
import type { StateView } from '../state-view';

export const opponentOf = (view: StateView, robot: RobotState): RobotState | undefined =>
  view.state.robots.find((candidate) => candidate.team !== robot.team);

/**
 * What a robot's own drive can make it do at this moment: its possible speed each way, as a share of
 * full speed. A short tap on the key gives little, and it fades while the robot rolls to a stop.
 */
export interface Effort {
  ahead: number;
  back: number;
  left: number;
  right: number;
  /** Match seconds of the last look, and of the last order to drive. */
  seen: number | null;
  ordered: number | null;
}

export const noEffort = (): Effort => ({
  ahead: 0,
  back: 0,
  left: 0,
  right: 0,
  seen: null,
  ordered: null,
});

export const drivesNow = ({ drive }: RobotState): boolean =>
  drive.forward !== 0 || drive.turn !== 0;

export function noteDrive(effort: Effort, robot: RobotState, time: number): void {
  const { forward, turn } = robot.drive;
  // Seen for the first time, a robot may already be at the speed it asks for.
  const step = effort.seen === null ? Infinity : time - effort.seen;
  const follow = (now: number, order: number): number =>
    order > now
      ? Math.min(order, now + step / SPEEDS_UP)
      : Math.max(order, 0, now - step / ROLLS_ON);
  effort.ahead = follow(effort.ahead, forward);
  effort.back = follow(effort.back, -forward);
  effort.left = follow(effort.left, turn);
  effort.right = follow(effort.right, -turn);
  effort.seen = time;
  if (drivesNow(robot)) effort.ordered = time;
}

export type Motion = Pick<RobotState, 'position' | 'velocity' | 'yawRate'>;

/** Not more than `most`, in the direction that `value` has. */
const limited = (value: number, most: number): number =>
  Math.sign(value) * Math.min(Math.abs(value), most);

/** The part of a robot's motion that its own drive explains. */
export function ownMotion(
  { position, rotation, velocity, yawRate }: RobotState,
  effort: Effort,
): Motion {
  const [aheadX, , aheadZ] = rotate(rotation, [1, 0, 0]);
  const yaw = limited(yawRate, (yawRate > 0 ? effort.left : effort.right) * FULL_TURN);
  const ahead = velocity[0] * aheadX + velocity[2] * aheadZ;
  const forward = limited(ahead, (ahead > 0 ? effort.ahead : effort.back) * FULL_SPEED);
  const [x, z] = [velocity[0] - forward * aheadX, velocity[2] - forward * aheadZ];
  // A robot turns about its front axle and slides a little, so its middle swings round.
  const swing = Math.min(1, (Math.abs(yaw) * TURNS_ABOUT) / (Math.hypot(x, z) || 1));
  return {
    position,
    velocity: [forward * aheadX + swing * x, 0, forward * aheadZ + swing * z],
    yawRate: yaw,
  };
}

const NOT_MOVED: Vec2 = [0, 0];

/**
 * The part of a robot's speed that its own drive does not explain, along x and z in m/s. It is zero
 * unless it is the larger part: the robot is parked and moves, or moves against its drive.
 */
export function strayMotion(robot: RobotState, effort: Effort): Vec2 {
  const [ownX, , ownZ] = ownMotion(robot, effort).velocity;
  const [x, z] = [robot.velocity[0] - ownX, robot.velocity[2] - ownZ];
  return Math.hypot(x, z) > Math.hypot(ownX, ownZ) ? [x, z] : NOT_MOVED;
}

/**
 * The speed at which the other robot moves this one: the two touch, and the other one's drive works
 * or has worked just now.
 */
export const movedBy = (
  view: StateView,
  theirs: Effort,
  robot: RobotState,
  effort: Effort,
): Vec2 =>
  view.robotsTouch && theirs.ordered !== null && view.state.time - theirs.ordered < ROLLS_ON
    ? strayMotion(robot, effort)
    : NOT_MOVED;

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
