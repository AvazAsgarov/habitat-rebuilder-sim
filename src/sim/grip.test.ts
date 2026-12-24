import { expect, test } from 'vitest';
import { getRobot } from '../robots';
import { conjugate, headingOf, rotate, sub, tiltAngle, wrapAngle } from '../shared/math';
import { Pilot, ROBOT, standing, touches } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const HALF_TURN = Math.PI / 2;

test.each(['block', 'cone'] as const)(
  'picks up a %s from the mat, turns once on the spot and still holds it',
  async (kind) => {
    const world = await PhysicsWorld.create({
      // A little beside the middle of the claw, as a player would leave it.
      pieces: [standing(kind, -1 + 0.312, 0.806)],
      robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1, z: 0.8, heading: 0 } }],
    });
    const pilot = new Pilot(world);
    const piece = () => world.observe().pieces[0]!;
    /** Where the piece is as seen from the claw. */
    const offset = () => {
      const { rotation, toolPoint } = pilot.robot;
      return rotate(conjugate(rotation), sub(piece().position, toolPoint));
    };
    pilot.goTo(kind === 'block' ? 'pickup-block' : 'pickup-cone');
    expect(piece().position[0]).toBeCloseTo(-1 + 0.312, 3);
    pilot.setGrip(true);
    const { joints } = pilot.robot;
    expect(joints['jaw-left']!.position).toBeCloseTo(joints['jaw-right']!.position, 3);
    pilot.goTo('carry');
    const lifted = piece().position[1];
    expect(lifted).toBeGreaterThan(0.19);
    const before = offset();

    let turned = 0;
    for (let last = headingOf(pilot.robot.rotation); turned < 4 * HALF_TURN;) {
      pilot.step(0, 1);
      const now = headingOf(pilot.robot.rotation);
      turned += wrapAngle(now - last);
      last = now;
    }
    pilot.wait(0.5);
    expect(Math.hypot(...sub(offset(), before))).toBeLessThan(0.005);
    expect(tiltAngle(piece().rotation)).toBeLessThan(0.05);
    expect(touches(world, 'piece:0', 'robot:blue:mechanism')).toBe(true);

    pilot.goTo(kind === 'block' ? 'pickup-block' : 'pickup-cone');
    pilot.setGrip(false);
    pilot.goTo('carry');
    expect(touches(world, 'piece:0', 'mat')).toBe(true);
    // The engine lets a piece sink in by 0.5 mm, also on one side only.
    expect(tiltAngle(piece().rotation)).toBeLessThan(0.017);
    world.dispose();
  },
);

// Half power is as fast as the driver program lets the robot turn; full power is all it can do.
test.each([
  ['block', 0.5, 0.002, 0.05],
  ['cone', 0.5, 0.002, 0.05],
  ['block', 1, 0.006, 0.1],
  ['cone', 1, 0.006, 0.2],
] as const)(
  'a %s stays in the claw for five fast turns with power %d',
  async (kind, power, slip, lean) => {
    const world = await PhysicsWorld.create({
      pieces: [standing(kind, -1 + 0.309, 0.8)],
      robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1, z: 0.8, heading: 0 } }],
    });
    const pilot = new Pilot(world);
    pilot.goTo(kind === 'block' ? 'pickup-block' : 'pickup-cone');
    pilot.setGrip(true);
    pilot.goTo('carry');
    const height = world.observe().pieces[0]!.position[1];
    pilot.drive(9.5, 0, power);
    const { position, rotation } = world.observe().pieces[0]!;
    expect(Math.abs(position[1] - height)).toBeLessThan(slip);
    expect(tiltAngle(rotation)).toBeLessThan(lean);
    world.dispose();
  },
);

test('the fingers squeeze with their servo strength and no more', async () => {
  const world = await PhysicsWorld.create({
    pieces: [standing('block', -1 + 0.309, 0.8)],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1, z: 0.8, heading: 0 } }],
  });
  const pilot = new Pilot(world);
  pilot.goTo('pickup-block');
  pilot.setGrip(true);
  const { gripper, joints } = getRobot(ROBOT);
  const [joint] = joints.filter(({ id }) => id === gripper.joints[0]);
  const strength = joint!.drive.type === 'servo' ? joint!.drive.strength : NaN;
  const forces = world['robots'][0]!.body.fingerForces(1 / world.rate);
  expect(forces).toHaveLength(2);
  for (const force of forces) expect(force / strength).toBeCloseTo(1, 1);
  world.dispose();
});

// Off its middle, the pads for the upper block come down on top of it and the lower ones close below.
test.each([
  [0.02, -0.003],
  [0.03, 0],
  [0.03, 0.006],
])('the lift stays down while its claw closes on a block %d m ahead, %d m aside', async (x, z) => {
  const start = {
    team: 'blue',
    robotId: 'tree-lifter',
    pose: { x: -1, z: 0.8, heading: 0 },
  } as const;
  const empty = await PhysicsWorld.create({ pieces: [], robots: [start] });
  new Pilot(empty).goTo('pickup-block');
  const [toolX, , toolZ] = empty.observe().robots[0]!.toolPoint;
  empty.dispose();
  const world = await PhysicsWorld.create({
    pieces: [standing('block', toolX + x, toolZ + z)],
    robots: [start],
  });
  const pilot = new Pilot(world);
  pilot.goTo('pickup-block');
  const height = (): number => world.observe().robots[0]!.toolPoint[1];
  const before = height();
  for (let i = 0; i < world.rate; i++) {
    world.step({ blue: { ...IDLE, grip: true } });
    expect(Math.abs(height() - before)).toBeLessThan(0.01);
    expect(world.observe().pieces[0]!.speed).toBeLessThan(0.5);
  }
  world.dispose();
});
