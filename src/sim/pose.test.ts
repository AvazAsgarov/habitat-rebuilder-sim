import { expect, test } from 'vitest';
import { getRobot, POSES } from '../robots';
import type { PoseName } from '../robots/types';
import { START_CUBE } from '../spec/kit';
import { add, rotate, tiltAngle, type Quat, type Vec3 } from '../shared/math';
import { corners, partTransforms, resolveLevels } from './robot/kinematics';
import { ROBOT, run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const robot = getRobot(ROBOT);
const create = () =>
  PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1.2, z: 1.2, heading: 0.7 } }],
  });

/** Height of the point between the pads, by the definition alone. */
function wantedHeight(pose: PoseName): number {
  const { part, toolPoint } = robot.gripper;
  const joints = resolveLevels(robot, robot.poses[pose].joints);
  const { position, rotation } = partTransforms(robot, joints).get(part)!;
  return add(position, rotate(rotation, toolPoint))[1];
}

test('in every pose the pads settle within 4 mm of their height, coming from any other pose', async () => {
  const world = await create();
  for (const pose of [...POSES, ...[...POSES].reverse(), 'carry', 'pickup-cone'] as PoseName[]) {
    run(world, 1 / 120, { ...IDLE, pose });
    run(world, 1.2, IDLE);
    const { toolPoint, joints } = world.observe().robots[0]!;
    expect(Math.abs(toolPoint[1] - wantedHeight(pose)), pose).toBeLessThan(0.004);
    for (const id of robot.gripper.joints) {
      expect(joints[id]!.position).toBeCloseTo(robot.poses[pose].open, 2);
    }
  }
  world.dispose();
});

test('the claw stays level while the arm swings', async () => {
  const world = await create();
  const claw = robot.parts.findIndex((part) => part.id === 'claw');
  for (const pose of ['pickup-block', 'carry', 'start'] as const) {
    for (let i = 0; i < 120; i++) {
      world.step({ blue: { ...IDLE, pose: i === 0 ? pose : null } });
      const rotation = Array.from(world.frame().robots[0]!.slice(claw * 7 + 3, claw * 7 + 7));
      expect(tiltAngle(rotation as unknown as Quat)).toBeLessThan(0.035);
    }
  }
  world.dispose();
});

test('at the start every part is inside the 20-inch cube', async () => {
  const world = await create();
  for (const seconds of [0, 0.5]) {
    run(world, seconds, IDLE);
    const numbers = world.frame().robots[0]!;
    const { rotation, position } = world.observe().robots[0]!;
    const back: Quat = [-rotation[0], -rotation[1], -rotation[2], rotation[3]];
    const points = robot.parts.flatMap((part, i) => {
      const [x, y, z, ...turn] = numbers.slice(i * 7, i * 7 + 7);
      return part.colliders.flatMap(corners).map((corner): Vec3 => {
        const place = add([x!, y!, z!], rotate(turn as unknown as Quat, corner));
        return rotate(back, [
          place[0] - position[0],
          place[1] - position[1],
          place[2] - position[2],
        ]);
      });
    });
    for (const axis of [0, 1, 2] as const) {
      const values = points.map((point) => point[axis]);
      expect(Math.max(...values) - Math.min(...values)).toBeLessThan(START_CUBE);
    }
    expect(Math.max(...points.map((point) => point[1]))).toBeLessThan(START_CUBE);
  }
  world.dispose();
});

test('by hand the arm moves at a part of its speed, stops softly, and keeps its limits', async () => {
  const world = await create();
  const arm = () => world.observe().robots[0]!.joints.arm!;
  run(world, 0.3, IDLE);
  const before = arm().position;
  run(world, 1, { ...IDLE, jog: { arm: -0.5 } });
  const moved = before - arm().position;
  const { speed, min } = robot.joints.find((joint) => joint.id === 'arm')!;
  expect(moved).toBeGreaterThan(speed * 0.5 * 0.8);
  expect(moved).toBeLessThan(speed * 0.5);
  run(world, 0.5, IDLE);
  const stopped = arm();
  expect(before - stopped.position).toBeLessThan(speed * 0.5 * 1.1);
  expect(stopped.position).toBeCloseTo(stopped.target, 2);
  run(world, 2, { ...IDLE, pose: 'pickup-block', jog: { arm: -1 } });
  expect(arm().target).toBeGreaterThanOrEqual(min - 1e-9);
  world.dispose();
});
