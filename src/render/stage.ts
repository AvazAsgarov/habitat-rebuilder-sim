/** Places robots and pieces by hand: the scene behind the menu needs no physics. */
import {
  add,
  fromAxisAngle,
  fromHeading,
  IDENTITY,
  multiply,
  rotate,
  sub,
  type Quat,
  type Vec3,
} from '../shared/math';
import { createRandom } from '../shared/random';
import { getRobot, ROBOTS, type RobotDefinition } from '../robots/index';
import type { PieceStart, SceneFrame, WorldSetup } from '../sim/types';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  PLAN,
  rectToWorld,
  TAPE_WIDTH,
  type StartPose,
  type Team,
} from '../spec/field';
import {
  BLOCK,
  BLOCK_COUNT,
  CONE,
  CONE_COUNT,
  PIECE_START_GAP,
  pieceHeight,
  pieceRadius,
  type PieceKind,
} from '../spec/pieces';

/** Positions of all parts and wheels for given joint angles, in the order of SceneFrame. */
export function placeRobot(
  robot: RobotDefinition,
  at: StartPose,
  joints: Readonly<Record<string, number>>,
  wheelAngle = 0,
): Float32Array {
  const base: { p: Vec3; q: Quat } = { p: [at.x, 0, at.z], q: fromHeading(at.heading) };
  // How each part has moved from its place with all joints at zero, in the robot frame.
  const moved = new Map<string, { p: Vec3; q: Quat }>();
  const motionOf = (id: string): { p: Vec3; q: Quat } => {
    const known = moved.get(id);
    if (known) return known;
    const joint = robot.joints.find((candidate) => candidate.child === id);
    let motion: { p: Vec3; q: Quat } = { p: [0, 0, 0], q: IDENTITY };
    if (joint) {
      const parent = motionOf(joint.parent);
      const value = joints[joint.id] ?? 0;
      const turn = joint.type === 'hinge' ? fromAxisAngle(joint.axis, value) : IDENTITY;
      const slide: Vec3 =
        joint.type === 'slider'
          ? [joint.axis[0] * value, joint.axis[1] * value, joint.axis[2] * value]
          : sub(joint.anchor, rotate(turn, joint.anchor));
      motion = { p: add(parent.p, rotate(parent.q, slide)), q: multiply(parent.q, turn) };
    }
    moved.set(id, motion);
    return motion;
  };
  const values: number[] = [];
  const put = (point: Vec3, own: Quat): void => {
    values.push(...add(base.p, rotate(base.q, point)), ...multiply(base.q, own));
  };
  for (const part of robot.parts) {
    const motion = motionOf(part.id);
    put(add(motion.p, rotate(motion.q, part.at)), motion.q);
  }
  for (const wheel of robot.wheels) put(wheel.at, fromAxisAngle([0, 0, 1], -wheelAngle));
  return new Float32Array(values);
}

/**
 * Joint values of a ready position with levelling joints already level. `grip` is the opening of
 * each finger when the claw holds something.
 */
export function jointsFor(
  robot: RobotDefinition,
  pose: keyof RobotDefinition['poses'],
  grip?: number,
): Record<string, number> {
  const joints: Record<string, number> = { ...robot.poses[pose].joints };
  for (const joint of robot.joints) {
    if (joint.levels) joints[joint.id] = (joints[joint.id] ?? 0) - (joints[joint.levels] ?? 0);
  }
  for (const id of robot.gripper.joints) {
    joints[id] = grip ?? robot.poses[pose].open;
  }
  return joints;
}

export const piecesFrame = (pieces: readonly PieceStart[]): Float32Array =>
  new Float32Array(pieces.flatMap(({ position, rotation }) => [...position, ...rotation]));

/** The three pieces of one tree standing in a container, `offset` metres along its long side. */
export function treeAt(team: Team, index: number, offset: number): PieceStart[] {
  const spot = CONTAINER_SPOTS.find((c) => c.team === team && c.index === index)!;
  const x = spot.position[0] + offset;
  const z = spot.position[2];
  const base = CONTAINER.floor;
  return [
    { kind: 'block', position: [x, base + BLOCK.height / 2, z], rotation: IDENTITY },
    { kind: 'block', position: [x, base + 1.5 * BLOCK.height, z], rotation: IDENTITY },
    {
      kind: 'cone',
      position: [x, base + 2 * BLOCK.height + CONE.height / 2, z],
      rotation: IDENTITY,
    },
  ];
}

/** Quarter of the container's length: two trees share the floor evenly there. */
export const TREE_OFFSET = CONTAINER.bottomLength / 4;

/** Opening of each finger around a piece that is held this far above its base. */
export const gripFor = (kind: PieceKind, above = 0.015): number =>
  kind === 'block' ? BLOCK.radius + 0.003 : CONE.radius * (1 - above / CONE.height) + 0.003;

/** A match in the middle: some trees stand, a robot carries a cone, the nursery is still full. */
export function idleStage(robotId = ROBOTS[0]!.id): { setup: WorldSetup; frame: SceneFrame } {
  const random = createRandom(2027);
  const pieces: PieceStart[] = [
    ...treeAt('blue', 1, -TREE_OFFSET),
    ...treeAt('blue', 1, TREE_OFFSET),
    ...treeAt('blue', 2, -TREE_OFFSET),
    ...treeAt('red', 0, TREE_OFFSET),
    ...treeAt('red', 2, -TREE_OFFSET),
  ];
  const robot = getRobot(robotId);
  const pose: StartPose = { x: 0.8, z: 0.55, heading: 2.35 };
  const joints = jointsFor(robot, 'carry', gripFor('cone', 0.055));
  const parts = placeRobot(robot, pose, joints, 0.4);
  const clawAt = robot.parts.findIndex((part) => part.id === robot.gripper.part) * 7;
  const tool = add(
    [parts[clawAt]!, parts[clawAt + 1]!, parts[clawAt + 2]!],
    rotate(
      [parts[clawAt + 3]!, parts[clawAt + 4]!, parts[clawAt + 5]!, parts[clawAt + 6]!],
      robot.gripper.toolPoint,
    ),
  );
  pieces.push({
    kind: 'cone',
    position: [tool[0], tool[1] - 0.04 + CONE.height / 2, tool[2]],
    rotation: IDENTITY,
  });

  const nursery = rectToWorld(PLAN.nursery);
  const count = (kind: PieceKind): number => pieces.filter((piece) => piece.kind === kind).length;
  const left: Record<PieceKind, number> = {
    block: BLOCK_COUNT - count('block'),
    cone: CONE_COUNT - count('cone'),
  };
  const placed: { x: number; z: number; r: number }[] = [];
  for (const kind of ['cone', 'block'] as const) {
    const r = pieceRadius(kind);
    for (let tries = 0; left[kind] > 0 && tries < 5000; tries++) {
      const edge = TAPE_WIDTH + r + PIECE_START_GAP;
      const x = nursery.minX + edge + random() * (nursery.maxX - nursery.minX - 2 * edge);
      const z = nursery.minZ + edge + random() * (nursery.maxZ - nursery.minZ - edge - r - 0.04);
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + PIECE_START_GAP)) continue;
      placed.push({ x, z, r });
      pieces.push({ kind, position: [x, pieceHeight(kind) / 2, z], rotation: IDENTITY });
      left[kind]--;
    }
  }
  return {
    setup: { pieces, robots: [{ team: 'red', robotId, pose }] },
    frame: { pieces: piecesFrame(pieces), robots: [parts] },
  };
}
