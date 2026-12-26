/** Helpers for the tests of this folder. */
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import type { Collider, RobotDefinition } from '../../robots/types';
import {
  conjugate,
  IDENTITY,
  rotate,
  sub,
  type Quat,
  type Transform,
  type Vec3,
} from '../../shared/math';
import { apply, compose } from '../../shared/transform';
import { FIELD_SIZE, WALL_HEIGHT, WALL_THICKNESS } from '../../spec/field';
import type { CameraPose } from '../cameras';

/** Where a point appears in the picture: -1 to 1 in both directions. */
export function project(pose: CameraPose, aspect: number, point: Vec3): Vector3 {
  const camera = new PerspectiveCamera((pose.fov * 180) / Math.PI, aspect, 0.05, 50);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld();
  const view = new Matrix4().copy(camera.matrixWorld).invert();
  const seen = new Vector3(...point).applyMatrix4(view);
  const front = seen.z < 0;
  seen.applyMatrix4(camera.projectionMatrix);
  seen.x += pose.shift[0];
  seen.y += pose.shift[1];
  return front ? seen : new Vector3(9, 9, 9);
}

/** True when the camera is inside the clear sheets or the rails, or the wall hides it from there. */
export function touchesWall([x, y, z]: Vec3): boolean {
  const out = Math.max(Math.abs(x), Math.abs(z)) - FIELD_SIZE / 2;
  return y < WALL_HEIGHT + 0.03 && out > -0.05 && out < WALL_THICKNESS + 0.05;
}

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

/** True when this shape at this place lies between two points. A cylinder counts as its box. */
export function isBetween(
  { shape, at, rotation = IDENTITY }: Collider,
  place: Transform,
  from: Vec3,
  to: Vec3,
): boolean {
  const size =
    shape.type === 'box' ? shape.size : [2 * shape.radius, shape.length, 2 * shape.radius];
  const { position, rotation: turn } = compose(place, { position: at, rotation });
  const [a, b] = [from, to].map((point) => rotate(conjugate(turn), sub(point, position))) as [
    Vec3,
    Vec3,
  ];
  let [enters, leaves] = [0, 1];
  for (const i of [0, 1, 2] as const) {
    const way = b[i] - a[i] || 1e-9;
    const [one, other] = [(-size[i]! / 2 - a[i]) / way, (size[i]! / 2 - a[i]) / way];
    enters = Math.max(enters, Math.min(one, other));
    leaves = Math.min(leaves, Math.max(one, other));
  }
  return enters < leaves;
}
