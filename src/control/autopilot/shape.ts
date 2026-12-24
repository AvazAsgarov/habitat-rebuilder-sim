/** What a driver has to know about the size of a robot, read from its definition. */
import { partTransforms, posePositions, solidsOf, toolPointIn } from '../../robots/placing';
import type { PoseName, RobotDefinition } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { corners } from '../../sim/robot/kinematics';
import { CONE } from '../../spec/pieces';

/** A box seen from above. Lengths in metres, measured from the axle around which the robot turns. */
export interface Box {
  readonly front: number;
  readonly back: number;
  /** Half its width. */
  readonly side: number;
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
  /** Everything that comes down among the pieces in this ready position. */
  hand(pose: PoseName): Box;
}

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
  const hand = (pose: PoseName): Box => {
    const places = partTransforms(robot, posePositions(robot, pose));
    const low = robot.parts
      .filter(({ role }) => role === 'mechanism')
      .flatMap((part) =>
        solidsOf(part)
          .map((solid) => corners(solid).map((point) => apply(places.get(part.id)!, point)))
          .filter((points) => points.some(([, y]) => y < CONE.height)),
      );
    return boxAround(low.flat(), axle);
  };
  return { axle, body, hand, reach: (pose) => toolPointIn(robot, pose)[0] - axle };
}

function boxAround(points: readonly Vec3[], axle: number): Box {
  const ahead = points.map(([x]) => x - axle);
  return {
    front: Math.max(...ahead),
    back: Math.min(...ahead),
    side: Math.max(...points.map(([, , z]) => Math.abs(z))),
  };
}
