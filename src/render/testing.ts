/** Helpers for the tests of this folder. */
import type { RobotDefinition } from '../robots/types';
import { IDENTITY, type Quat, type Vec3 } from '../shared/math';
import { apply, compose } from '../shared/transform';

/** Corners of all boxes, and points on the rims of all cylinders, placed as in SceneFrame. */
export function robotCorners(robot: RobotDefinition, values: Float32Array): Vec3[] {
  return robot.parts.flatMap(({ colliders }, part) => {
    const [x, y, z, ...turn] = values.slice(part * 7, part * 7 + 7);
    const place = { position: [x!, y!, z!] as Vec3, rotation: turn as unknown as Quat };
    return colliders.flatMap(({ shape, at, rotation = IDENTITY }) => {
      let size: Vec3;
      if (shape.type === 'box') size = shape.size;
      else size = [Math.SQRT2 * shape.radius, shape.length, Math.SQRT2 * shape.radius];
      const frame = compose(place, { position: at, rotation });
      return Array.from({ length: 8 }, (_, i) =>
        apply(frame, [
          ((i & 1 ? 1 : -1) * size[0]) / 2,
          ((i & 2 ? 1 : -1) * size[1]) / 2,
          ((i & 4 ? 1 : -1) * size[2]) / 2,
        ]),
      );
    });
  });
}
