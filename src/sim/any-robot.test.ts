import { expect, test } from 'vitest';
import { POSES, ROBOTS } from '../robots';
import type { Collider, Part, Pose, PoseName, RobotDefinition } from '../robots/types';
import { sub, tiltAngle, type Vec3 } from '../shared/math';
import { BLOCK } from '../spec/pieces';
import { Pilot, run, standing, touches } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

/** Two made-up robots, unlike Class Bot Plus in every joint, built from data alone. */
const [classBot] = ROBOTS;
const { parts: classParts, wheels, driveMotor, ...rest } = classBot!;
const frame = classParts[0]!;
const box = (size: Vec3, at: Vec3, material: Collider['material'] = 'aluminium'): Collider => ({
  shape: { type: 'box', size },
  at,
  material,
});
const part = (id: string, mass: number, at: Vec3, colliders: readonly Collider[]): Part => ({
  id,
  role: 'mechanism',
  mass,
  at,
  colliders,
});
const poses = (heights: Partial<Record<PoseName, Pose>>, other: Pose): Record<PoseName, Pose> =>
  Object.fromEntries(POSES.map((name) => [name, heights[name] ?? other])) as Record<PoseName, Pose>;

/** A claw on a carriage that a motor pulls straight up a mast. */
const REACH = 0.32;
const GRIP = 0.025;
const tower: RobotDefinition = {
  ...rest,
  id: 'test-tower',
  wheels,
  driveMotor,
  parts: [
    frame,
    part('carriage', 0.5, [0.2, 0.2, 0], [box([0.03, 0.04, 0.2], [0, 0, 0])]),
    ...([-1, 1] as const).map((side) =>
      part(
        side < 0 ? 'left' : 'right',
        0.08,
        [REACH, 0.2, side * 0.05],
        [
          box([0.04, 0.04, 0.006], [0, 0, side * 0.003], 'pad'),
          box([0.1, 0.02, 0.006], [-0.06, 0, side * 0.006]),
        ],
      ),
    ),
  ],
  joints: [
    {
      id: 'lift',
      type: 'slider',
      parent: frame.id,
      child: 'carriage',
      anchor: [0.2, 0.2, 0],
      axis: [0, 1, 0],
      min: -0.18,
      max: 0.25,
      // For a slider: m/s and N.
      drive: { type: 'motor', motor: { freeSpeed: 0.6, stallTorque: 60, stallCurrent: 9 } },
      speed: 0.4,
    },
    ...([-1, 1] as const).map((side) => ({
      id: side < 0 ? 'finger-left' : 'finger-right',
      type: 'slider' as const,
      parent: 'carriage',
      child: side < 0 ? 'left' : 'right',
      anchor: [REACH, 0.2, side * 0.05] as Vec3,
      axis: [0, 0, side] as Vec3,
      min: -0.045,
      max: 0.01,
      drive: { type: 'servo' as const, strength: 4 },
      speed: 0.15,
    })),
  ],
  gripper: {
    joints: ['finger-left', 'finger-right'],
    closed: -0.04,
    part: 'carriage',
    toolPoint: [REACH - 0.2, 0, 0],
  },
  poses: poses(
    {
      start: { joints: { lift: 0 }, open: 0 },
      'pickup-block': { joints: { lift: GRIP - 0.2 }, open: 0 },
      carry: { joints: { lift: 0.2 }, open: 0 },
    },
    { joints: { lift: 0 }, open: 0 },
  ),
};

/** A roller in front, and a tube behind it that a one-sided gate shuts from below. */
const TUBE = 0.1;
const TUBE_X = 0.27;
const GATE_Y = 0.12;
const wall = (x: number, z: number): Collider =>
  box(
    x ? [0.004, 0.12, TUBE + 0.008] : [TUBE, 0.12, 0.004],
    [x * (TUBE / 2 + 0.002), 0, z * (TUBE / 2 + 0.002)],
    'plastic',
  );
const roller: RobotDefinition = {
  ...rest,
  id: 'test-roller',
  wheels,
  driveMotor,
  parts: [
    frame,
    part(
      'tube',
      0.3,
      [TUBE_X, GATE_Y + 0.08, 0],
      [wall(1, 0), wall(-1, 0), wall(0, 1), wall(0, -1)],
    ),
    part('gate', 0.05, [TUBE_X, GATE_Y, 0], [box([TUBE, 0.004, TUBE], [0, 0, 0], 'plastic')]),
    part(
      'roller',
      0.1,
      [TUBE_X + 0.1, 0.1, 0],
      [
        {
          shape: { type: 'cylinder', radius: 0.02, length: 0.16 },
          at: [0, 0, 0],
          rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
          material: 'pad',
        },
      ],
    ),
  ],
  joints: [
    {
      id: 'tilt',
      type: 'hinge',
      parent: frame.id,
      child: 'tube',
      anchor: [TUBE_X, GATE_Y + 0.08, 0],
      axis: [0, 0, 1],
      min: -0.2,
      max: 0.2,
      drive: { type: 'servo', strength: 1.1 },
      speed: 2,
    },
    {
      id: 'gate',
      type: 'slider',
      parent: frame.id,
      child: 'gate',
      anchor: [TUBE_X, GATE_Y, 0],
      axis: [0, 0, 1],
      min: 0,
      max: 0.11,
      drive: { type: 'servo', strength: 5 },
      speed: 0.3,
    },
    {
      id: 'spin',
      type: 'hinge',
      parent: 'tube',
      child: 'roller',
      anchor: [TUBE_X + 0.1, 0.1, 0],
      axis: [0, 0, 1],
      min: -Infinity,
      max: Infinity,
      drive: { type: 'motor', motor: { freeSpeed: 30, stallTorque: 1, stallCurrent: 4 } },
      speed: 20,
    },
  ],
  gripper: { joints: ['gate'], closed: 0, part: 'tube', toolPoint: [0, 0, 0] },
  poses: poses({ start: { joints: { tilt: 0 }, open: 0 } }, { joints: { tilt: 0 }, open: 0.11 }),
};
(ROBOTS as RobotDefinition[]).push(tower, roller);

const POSE = { x: -1, z: 0.8, heading: 0 };
const create = (robotId: string, pieces: PhysicsWorld['setup']['pieces']) =>
  PhysicsWorld.create({ pieces, robots: [{ team: 'blue', robotId, pose: POSE }] });

test('a claw on a straight lift picks up a block, raises it and keeps it in a turn', async () => {
  const world = await create(tower.id, [standing('block', POSE.x + REACH, POSE.z)]);
  const pilot = new Pilot(world);
  const start = pilot.robot;
  expect(start.toolPoint[1]).toBeCloseTo(0.2, 2);
  pilot.goTo('pickup-block');
  expect(Math.abs(pilot.robot.toolPoint[1] - GRIP)).toBeLessThan(0.004);
  pilot.setGrip(true);
  const { joints } = pilot.robot;
  expect(joints['finger-left']!.position).toBeCloseTo(joints['finger-right']!.position, 3);
  pilot.goTo('carry', 2);
  expect(Math.abs(pilot.robot.toolPoint[1] - 0.4)).toBeLessThan(0.004);
  pilot.drive(2, 0, 0.8);
  pilot.wait(0.5);
  const { position, rotation } = world.observe().pieces[0]!;
  const offset = sub(position, pilot.robot.toolPoint);
  expect(Math.hypot(offset[0], offset[2])).toBeLessThan(0.01);
  expect(position[1]).toBeGreaterThan(0.38);
  expect(tiltAngle(rotation)).toBeLessThan(0.1);
  pilot.setGrip(false);
  pilot.wait(1);
  expect(world.observe().pieces[0]!.position[1]).toBeLessThan(0.1);
  world.dispose();
});

test('a roller turns on and on at its speed, both ways, and stops', async () => {
  const world = await create(roller.id, []);
  const spin = () => world.observe().robots[0]!.joints.spin!.position;
  run(world, 1, { ...IDLE, grip: true, jog: { spin: 1 } });
  const before = spin();
  run(world, 3, { ...IDLE, grip: true, jog: { spin: 1 } });
  expect((spin() - before) / 3).toBeCloseTo(20, 0);
  run(world, 1, { ...IDLE, grip: true });
  const stopped = spin();
  run(world, 1, { ...IDLE, grip: true });
  expect(Math.abs(spin() - stopped)).toBeLessThan(0.05);
  run(world, 3, { ...IDLE, grip: true, jog: { spin: -0.5 } });
  expect(spin()).toBeLessThan(stopped - 20);
  world.dispose();
});

test('a gate keeps blocks in the tube, also in a rescue, until it opens', async () => {
  const x = POSE.x + TUBE_X;
  const pieces = [0, 1].map((i) =>
    standing('block', x, POSE.z, GATE_Y + 0.004 + i * (BLOCK.height + 0.001)),
  );
  const world = await create(roller.id, pieces);
  const heights = () => world.observe().pieces.map((piece) => piece.position[1]);
  run(world, 0.5, { ...IDLE, grip: true });
  run(world, 1, { ...IDLE, grip: true, forward: 0.8, turn: 0.4 });
  world.rescue('blue');
  run(world, 5.5, { ...IDLE, grip: true });
  for (const height of heights()) expect(height).toBeGreaterThan(GATE_Y);
  expect(touches(world, 'piece:0', 'robot:blue:mechanism')).toBe(true);
  world.step({ blue: { ...IDLE, grip: false, pose: 'carry' } });
  run(world, 1.5, IDLE);
  for (const height of heights()) expect(height).toBeLessThan(GATE_Y);
  expect(world.returned).toBe(0);
  world.dispose();
});
