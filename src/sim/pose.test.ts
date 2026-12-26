import { expect, test } from 'vitest';
import { POSES, ROBOTS } from '../robots';
import { solidsOf, toolPointIn } from '../robots/placing';
import { isPowered, type PoseName, type RobotDefinition } from '../robots/types';
import { START_CUBE } from '../spec/kit';
import { degrees } from '../spec/units';
import { add, rotate, tiltAngle, type Quat, type Vec3 } from '../shared/math';
import { corners } from './robot/kinematics';
import { run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const create = ({ id }: RobotDefinition) =>
  PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: id, pose: { x: -1.2, z: 1.2, heading: 0.7 } }],
  });

test.each(ROBOTS)(
  '$name settles within 4 mm of every pose, coming from any other',
  async (robot) => {
    const world = await create(robot);
    for (const pose of [...POSES, ...[...POSES].reverse(), 'carry', 'pickup-cone'] as PoseName[]) {
      run(world, 1 / 120, { ...IDLE, pose });
      run(world, 1.2, IDLE);
      const { toolPoint, joints } = world.observe().robots[0]!;
      expect(Math.abs(toolPoint[1] - toolPointIn(robot, pose)[1]), pose).toBeLessThan(0.004);
      for (const id of robot.gripper.joints) {
        expect(joints[id]!.position).toBeCloseTo(robot.poses[pose].open, 2);
      }
    }
    world.dispose();
  },
);

test.each(ROBOTS)('the claw of $name stays level while the arm swings', async (robot) => {
  const world = await create(robot);
  const claw = robot.parts.findIndex((part) => part.id === robot.gripper.part);
  for (const pose of ['pickup-block', 'carry', 'start'] as const) {
    for (let i = 0; i < 120; i++) {
      world.step({ blue: { ...IDLE, pose: i === 0 ? pose : null } });
      const rotation = Array.from(world.frame().robots[0]!.slice(claw * 7 + 3, claw * 7 + 7));
      expect(tiltAngle(rotation as unknown as Quat)).toBeLessThan(degrees(1));
    }
  }
  world.dispose();
});

test.each(ROBOTS)('at the start all of $name is inside the 20-inch cube', async (robot) => {
  const world = await create(robot);
  for (const seconds of [0, 0.5]) {
    run(world, seconds, IDLE);
    const numbers = world.frame().robots[0]!;
    const { rotation, position } = world.observe().robots[0]!;
    const back: Quat = [-rotation[0], -rotation[1], -rotation[2], rotation[3]];
    const points = robot.parts.flatMap((part, i) => {
      const [x, y, z, ...turn] = numbers.slice(i * 7, i * 7 + 7);
      return solidsOf(part)
        .flatMap(corners)
        .map((corner): Vec3 => {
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

test.each(ROBOTS)(
  'by hand the arm of $name moves, stops softly and keeps its limits',
  async (robot) => {
    const world = await create(robot);
    const id = robot.keys.hand[0].joints[0]!;
    const arm = () => world.observe().robots[0]!.joints[id]!;
    run(world, 0.3, IDLE);
    const before = arm().position;
    run(world, 1, { ...IDLE, jog: { [id]: -0.5 } });
    const moved = before - arm().position;
    const { speed, min } = robot.joints.filter(isPowered).find((joint) => joint.id === id)!;
    expect(moved).toBeGreaterThan(speed * 0.5 * 0.8);
    expect(moved).toBeLessThan(speed * 0.5);
    run(world, 0.5, IDLE);
    const stopped = arm();
    expect(before - stopped.position).toBeLessThan(speed * 0.5 * 1.1);
    expect(stopped.position).toBeCloseTo(stopped.target, 2);
    run(world, 2, { ...IDLE, pose: 'pickup-block', jog: { [id]: -1 } });
    expect(arm().target).toBeGreaterThanOrEqual(min - 1e-9);
    world.dispose();
  },
);

const joints = ROBOTS.flatMap((robot) =>
  robot.keys.hand
    .flatMap((keys) => keys?.joints ?? [])
    .map((id) => ({ name: robot.name, robot, id })),
);

test.each(joints)('the $id joint of $name goes both ways by hand', async ({ robot, id }) => {
  const world = await create(robot);
  const position = () => world.observe().robots[0]!.joints[id]!.position;
  run(world, 1 / 120, { ...IDLE, pose: 'carry' });
  run(world, 1.3, IDLE);
  for (const way of [-1, 1]) {
    const before = position();
    run(world, 0.5, { ...IDLE, jog: { [id]: way } });
    expect((position() - before) * way).toBeGreaterThan(0.2);
  }
  world.dispose();
});
