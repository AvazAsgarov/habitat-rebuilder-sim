/** How fast two robots move against each other at the place where they meet. */
import type { Vec2, Vec3 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { PUSH_SPEED } from '../limits';
import type { StateView } from '../state-view';

export type Motion = Pick<RobotState, 'position' | 'velocity' | 'yawRate'>;

/** Speeds of the two robots towards each other in m/s. Negative means away. */
export interface Closing {
  readonly own: number;
  readonly theirs: number;
}

export const opponentOf = (view: StateView, robot: RobotState): RobotState | undefined =>
  view.state.robots.find((candidate) => candidate.team !== robot.team);

const flat = ([x, , z]: Vec3): Vec2 => [x, z];

function unit(from: Vec2, to: Vec2): Vec2 {
  const [x, z] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(x, z);
  return length > 0 ? [x / length, z / length] : [0, 0];
}

/** The claw that touches, or else the corner of a drivetrain that is nearest to the other robot. */
function meetingPoint(view: StateView, robot: RobotState, other: RobotState): Vec2 {
  if (view.reaching.has(robot.team)) return flat(robot.toolPoint);
  if (view.reaching.has(other.team)) return flat(other.toolPoint);
  const corners = [
    ...robot.footprint.map((corner) => ({ corner, to: flat(other.position) })),
    ...other.footprint.map((corner) => ({ corner, to: flat(robot.position) })),
  ].map(({ corner, to }) => ({
    corner,
    distance: Math.hypot(corner[0] - to[0], corner[1] - to[1]),
  }));
  return corners.reduce((best, next) => (next.distance < best.distance ? next : best)).corner;
}

/** Speed of the point of this robot that is at `at`: driving plus turning. */
function speedAt({ position, velocity, yawRate }: Motion, at: Vec2, direction: Vec2): number {
  const x = velocity[0] + yawRate * (at[1] - position[2]);
  const z = velocity[2] - yawRate * (at[0] - position[0]);
  return x * direction[0] + z * direction[1];
}

/**
 * The speeds along the lines on which one robot can hit the other: from middle to middle for a
 * crash, and through the meeting point for a claw or a corner that swings round. The contacts do
 * not say in which direction the surfaces press, so all three are looked at.
 */
export function closings(
  view: StateView,
  robot: RobotState,
  other: RobotState,
  ownMotion: Motion = robot,
  theirMotion: Motion = other,
): Closing[] {
  const at = meetingPoint(view, robot, other);
  const [here, there] = [flat(robot.position), flat(other.position)];
  return [unit(here, there), unit(at, there), unit(here, at)].map((direction) => ({
    own: speedAt(ownMotion, at, direction),
    theirs: -speedAt(theirMotion, at, direction),
  }));
}

/** How fast `robot` pushes `other` in front of it, in m/s; 0 when it does not. */
export function pushSpeed(view: StateView, robot: RobotState, other: RobotState): number {
  if (!view.robotsTouch) return 0;
  const pushes = closings(view, robot, other).map(({ own, theirs }) => Math.min(own, -theirs));
  const speed = Math.max(...pushes);
  return speed > PUSH_SPEED ? speed : 0;
}
