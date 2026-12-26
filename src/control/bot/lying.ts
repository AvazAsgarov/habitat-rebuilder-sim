/** A robot that has fallen over: its arm and its frame cover more of the floor than its wheels. */
import { getRobot } from '../../robots';
import { partTransforms, solidsOf } from '../../robots/placing';
import { tiltAngle, type Vec2, type Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { convexHull } from '../../sim/geometry';
import { corners } from '../../sim/robot/kinematics';
import type { RobotState } from '../../sim/types';
import { degrees } from '../../spec/units';

/** No robot that drives leans as far as this, not even on the bumper. */
const FALLEN = degrees(30);

export const liesDown = ({ rotation }: RobotState): boolean => tiltAngle(rotation) > FALLEN;

/** Every part of a robot seen from above, however it lies. */
export function shadowOf(state: RobotState): Vec2[] {
  const robot = getRobot(state.robotId);
  const joints = Object.fromEntries(
    Object.entries(state.joints).map(([id, { position }]) => [id, position]),
  );
  const places = partTransforms(robot, joints);
  const parts = robot.parts.flatMap((part) =>
    solidsOf(part)
      .flatMap(corners)
      .map((point) => apply(places.get(part.id)!, point)),
  );
  const wheels = robot.wheels.flatMap(({ at: [x, y, z], radius, width }) =>
    [-1, 1].flatMap((up) =>
      [-1, 1].flatMap((ahead) =>
        [-1, 1].map((side): Vec3 => [x + ahead * radius, y + up * radius, z + (side * width) / 2]),
      ),
    ),
  );
  return convexHull(
    [...parts, ...wheels].map((point): Vec2 => {
      const [x, , z] = apply(state, point);
      return [x, z];
    }),
  );
}
