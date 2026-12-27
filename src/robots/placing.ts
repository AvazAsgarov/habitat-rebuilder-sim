/** Where a robot's parts are for given joint positions, read from its definition alone. */
import {
  fromAxisAngle,
  IDENTITY,
  rotate,
  scale,
  sub,
  type Transform,
  type Vec3,
} from '../shared/math';
import { apply, compose } from '../shared/transform';
import type { Collider, Joint, Part, PoseName, RobotDefinition } from './types';

export type JointValues = Readonly<Record<string, number>>;

/** Everything of a part that something else can touch. */
export const solidsOf = ({ colliders, covers = [] }: Part): readonly Collider[] => [
  ...colliders,
  ...covers,
];

/** Real joint positions for commanded ones: a joint that follows another one adds its movement. */
export function jointPositions(robot: RobotDefinition, targets: JointValues): JointValues {
  return Object.fromEntries(
    robot.joints.map(({ id, follows }) => {
      const own = targets[id] ?? 0;
      return [id, follows ? own + follows.ratio * (targets[follows.joint] ?? 0) : own];
    }),
  );
}

/** Real joint positions in a ready position. `opening` is that of each jaw, open when missing. */
export function posePositions(
  robot: RobotDefinition,
  pose: PoseName,
  opening?: number,
): JointValues {
  const { joints, open } = robot.poses[pose];
  const jaws = robot.gripper.joints.map((id) => [id, opening ?? open]);
  return jointPositions(robot, { ...joints, ...Object.fromEntries(jaws) });
}

/** Place of every part in the robot frame, in the order of the definition. */
export function partTransforms(
  robot: RobotDefinition,
  joints: JointValues,
): Map<string, Transform> {
  const jointOf = new Map(robot.joints.map((joint) => [joint.child, joint]));
  const partMoves = new Map<string, Transform>();
  /** Movement of a part away from its place with every joint at zero. */
  const moveOf = (id: string): Transform => {
    const known = partMoves.get(id);
    if (known) return known;
    const joint = jointOf.get(id);
    const move = joint
      ? compose(moveOf(joint.parent), jointMove(joint, joints[joint.id] ?? 0))
      : { position: [0, 0, 0] as Vec3, rotation: IDENTITY };
    partMoves.set(id, move);
    return move;
  };
  return new Map(
    robot.parts.map((part) => [
      part.id,
      compose(moveOf(part.id), { position: part.at, rotation: IDENTITY }),
    ]),
  );
}

function jointMove(joint: Joint, value: number): Transform {
  if (joint.type === 'slider') {
    return { position: scale(joint.axis, value), rotation: IDENTITY };
  }
  const rotation = fromAxisAngle(joint.axis, value);
  return { position: sub(joint.anchor, rotate(rotation, joint.anchor)), rotation };
}

/** The point between the pads in the robot frame, in a ready position. */
export function toolPointIn(robot: RobotDefinition, pose: PoseName): Vec3 {
  const { part, toolPoint } = robot.gripper;
  return apply(partTransforms(robot, posePositions(robot, pose)).get(part)!, toolPoint);
}

/**
 * How far in front of its middle a robot turns, in metres. That is at the axle with the grip wheels,
 * because the omni wheels at the other end slide.
 */
export function turnsAbout({ wheels }: RobotDefinition): number {
  const grip = wheels.filter(({ type }) => type === 'grip');
  return grip.reduce((sum, { at }) => sum + at[0], 0) / (grip.length || 1);
}

/**
 * Where the claw comes down, on the floor in the robot frame. A lift that swings moves the claw
 * forward on its way down, so this is not the spot right below a raised claw.
 */
export function landingPoint(robot: RobotDefinition): Vec3 {
  const [x, , z] = toolPointIn(robot, 'pickup-block');
  return [x, 0, z];
}

/**
 * Radius of an open hand, such as a tube, around its tool point. 0 for a claw, whose hand has
 * nothing that low.
 */
export function mouthRadius({ parts, gripper }: RobotDefinition): number {
  const hand = parts.find(({ id }) => id === gripper.part)!;
  let radius = 0;
  for (const { shape, at, rotation } of hand.colliders) {
    if (shape.type !== 'box') continue;
    const [x, y] = [shape.size[0] / 2, shape.size[1] / 2];
    for (const corner of [
      [x, -y, 0],
      [-x, -y, 0],
    ] as const) {
      const turned = rotation ? rotate(rotation, corner) : corner;
      const [dx, dy, dz] = sub(
        [at[0] + turned[0], at[1] + turned[1], at[2] + turned[2]],
        gripper.toolPoint,
      );
      if (Math.abs(dy) < 0.015) radius = Math.max(radius, Math.hypot(dx, dz));
    }
  }
  return radius;
}
