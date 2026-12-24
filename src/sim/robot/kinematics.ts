/** How heavy a robot's parts are for a joint, read from its definition alone. */
import { add, dot, IDENTITY, rotate, scale, sub, type Vec3 } from '../../shared/math';
import { partTransforms, type JointValues } from '../../robots/placing';
import type { Collider, Joint, Part, RobotDefinition, Shape } from '../../robots/types';
import { apply } from '../../shared/transform';

const GRAVITY: Vec3 = [0, -9.81, 0];

/** The part a joint moves and everything that hangs on it. */
function carriedBy(robot: RobotDefinition, joint: Joint): Part[] {
  const ids = new Set([joint.child]);
  for (let size = 0; size !== ids.size;) {
    size = ids.size;
    for (const { parent, child } of robot.joints) if (ids.has(parent)) ids.add(child);
  }
  return robot.parts.filter((part) => ids.has(part.id));
}

/** Mass (slider, kg) or moment of inertia (hinge, kg m2) that a joint has to move. */
export function inertiaFor(robot: RobotDefinition, joint: Joint): number {
  let inertia = 0;
  for (const part of carriedBy(robot, joint)) {
    if (joint.type === 'slider') {
      inertia += part.mass;
      continue;
    }
    const total = part.colliders.reduce((sum, { shape }) => sum + volume(shape), 0);
    for (const collider of part.colliders) {
      const mass = (part.mass * volume(collider.shape)) / total;
      const center = add(part.at, collider.at);
      inertia += mass * squaredDistance(joint, center);
      // A solid box around its own middle has a third of the inertia of its corners alone.
      for (const corner of corners(collider)) {
        inertia +=
          (mass * squaredDistance(joint, add(joint.anchor, sub(corner, collider.at)))) / 24;
      }
    }
  }
  return inertia;
}

function squaredDistance(joint: Joint, point: Vec3): number {
  const arm = sub(point, joint.anchor);
  const along = dot(arm, joint.axis);
  return dot(arm, arm) - along * along;
}

/** Torque or force that keeps a joint from sinking under the weight of the robot's own parts. */
export function holdingLoad(robot: RobotDefinition, joint: Joint, joints: JointValues): number {
  const places = partTransforms(robot, joints);
  const parent = places.get(joint.parent)!;
  const parentAt = robot.parts.find((part) => part.id === joint.parent)!.at;
  const anchor = apply(parent, sub(joint.anchor, parentAt));
  const axis = rotate(parent.rotation, joint.axis);
  let load = 0;
  for (const part of carriedBy(robot, joint)) {
    const weight = scale(GRAVITY, part.mass);
    if (joint.type === 'slider') {
      load -= dot(weight, axis);
      continue;
    }
    const arm = sub(apply(places.get(part.id)!, middleOf(part)), anchor);
    load -= dot(cross(arm, weight), axis);
  }
  return load;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const volume = (shape: Shape): number =>
  shape.type === 'box'
    ? shape.size[0] * shape.size[1] * shape.size[2]
    : Math.PI * shape.radius ** 2 * shape.length;

function middleOf(part: Part): Vec3 {
  if (part.centerOfMass) return part.centerOfMass;
  let total = 0;
  let sum: Vec3 = [0, 0, 0];
  for (const { shape, at } of part.colliders) {
    total += volume(shape);
    sum = add(sum, scale(at, volume(shape)));
  }
  return scale(sum, 1 / total);
}

/** The eight corners of the box around a collider, in the part's frame. */
export function corners({ shape, at, rotation }: Collider): Vec3[] {
  const [x, y, z] =
    shape.type === 'box' ? shape.size : [2 * shape.radius, shape.length, 2 * shape.radius];
  return [-0.5, 0.5].flatMap((i) =>
    [-0.5, 0.5].flatMap((j) =>
      [-0.5, 0.5].map((k) => add(at, rotate(rotation ?? IDENTITY, [i * x, j * y, k * z]))),
    ),
  );
}
