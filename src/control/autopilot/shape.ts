/** What a driver has to know about the size of a robot, read from its definition. */
import {
  partTransforms,
  posePositions,
  solidsOf,
  toolPointIn,
  type JointValues,
} from '../../robots/placing';
import type { PoseName, RobotDefinition } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { corners } from '../../sim/robot/kinematics';
import { WALL_HEIGHT } from '../../spec/field';
import { CONE } from '../../spec/pieces';

/** A box seen from above. Lengths in metres, measured from the axle around which the robot turns. */
export interface Box {
  readonly front: number;
  readonly back: number;
  /** Half its width. */
  readonly side: number;
}

/** Everything that comes down among the pieces in a ready position. */
export interface Hand extends Box {
  /** The room between the walls that it needs on its way down. An arm swings further out there. */
  readonly way: Box;
}

export interface Shape {
  /**
   * From the middle of the robot forward to the axle with the grip wheels. The robot turns around
   * its middle, because the omni wheels at the other end slide.
   */
  readonly axle: number;
  /** Frame and wheels. */
  readonly body: Box;
  /** From the axle forward to where the hand comes down in this ready position. */
  reach(pose: PoseName): number;
  hand(pose: PoseName): Hand;
}

/** The hand is looked at in so many places between carrying and a ready position. */
const STOPS = [0, 0.25, 0.5, 0.75, 1];

export function shapeOf(robot: RobotDefinition): Shape {
  const grip = robot.wheels.filter(({ type }) => type === 'grip');
  const axle = grip.reduce((sum, { at }) => sum + at[0], 0) / (grip.length || 1);
  const frame = robot.parts[0]!;
  const body = boxAround(
    [
      ...frame.colliders.flatMap(corners).map(([x, y, z]): Vec3 => [x + frame.at[0], y, z]),
      ...robot.wheels.flatMap(({ at: [x, y, z], radius, width }) =>
        [-1, 1].map((end): Vec3 => [x + end * radius, y, z + (Math.sign(z) * width) / 2]),
      ),
    ],
    axle,
  );
  /** Corners of every moving part that reaches down below a height. */
  const lowerThan = (height: number, joints: JointValues): Vec3[] => {
    const places = partTransforms(robot, joints);
    return robot.parts
      .filter(({ role }) => role === 'mechanism')
      .flatMap((part) =>
        solidsOf(part)
          .map((solid) => corners(solid).map((point) => apply(places.get(part.id)!, point)))
          .filter((points) => points.some(([, y]) => y < height)),
      )
      .flat();
  };
  const hand = (pose: PoseName): Hand => {
    const [from, to] = [posePositions(robot, 'carry'), posePositions(robot, pose)];
    const between = (part: number): JointValues =>
      Object.fromEntries(
        Object.entries(to).map(([id, end]) => [id, from[id]! + part * (end - from[id]!)]),
      );
    return {
      ...boxAround(lowerThan(CONE.height, to), axle),
      way: boxAround(
        STOPS.flatMap((part) => lowerThan(WALL_HEIGHT, between(part))),
        axle,
      ),
    };
  };
  // A bot asks for them before every move, and every match of the strategy lab waits for its bot.
  return {
    ...{ axle, body },
    hand: remembered(hand),
    reach: remembered((pose) => toolPointIn(robot, pose)[0] - axle),
  };
}

/** The robot does not change, so every pose has to be worked out only once. */
function remembered<T>(find: (pose: PoseName) => T): (pose: PoseName) => T {
  const known = new Map<PoseName, T>();
  return (pose) => {
    if (!known.has(pose)) known.set(pose, find(pose));
    return known.get(pose)!;
  };
}

function boxAround(points: readonly Vec3[], axle: number): Box {
  const ahead = points.map(([x]) => x - axle);
  return {
    front: Math.max(...ahead),
    back: Math.min(...ahead),
    side: Math.max(...points.map(([, , z]) => Math.abs(z))),
  };
}
