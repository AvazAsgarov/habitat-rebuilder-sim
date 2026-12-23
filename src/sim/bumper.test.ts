import { expect, test } from 'vitest';
import { getRobot } from '../robots';
import { conjugate, headingOf, rotate, sub, tiltAngle, type Quat, type Vec3 } from '../shared/math';
import { BUMPER, BUMPER_PROFILE } from '../spec/field';
import { touches, Pilot, ROBOT, standing } from './testing';
import { PhysicsWorld } from './world';

const X = -1;
/** From the middle of the robot to its claw in the low poses. */
const REACH = 0.309;
/** The lowest box of the frame: the part that must stay clear of the bumper. */
const belly = getRobot(ROBOT).parts[0]!.colliders[0]!;
const underside = belly.at[1] - (belly.shape.type === 'box' ? belly.shape.size[1] / 2 : 0);
const halfLength = belly.shape.type === 'box' ? belly.shape.size[0] / 2 : 0;

function bumperHeight(offset: number): number {
  for (let i = 1; i < BUMPER_PROFILE.length; i++) {
    const [from, low] = BUMPER_PROFILE[i - 1]!;
    const [to, high] = BUMPER_PROFILE[i]!;
    if (to > from && offset >= from && offset <= to) {
      return low + ((high - low) * (offset - from)) / (to - from);
    }
  }
  return 0;
}

/** Smallest height of the frame's underside over the bumper, from corners and edges of both. */
function clearance(world: PhysicsWorld): number {
  const [x, y, z, qx, qy, qz, qw] = world.frame().robots[0]!;
  const position: Vec3 = [x!, y!, z!];
  const rotation: Quat = [qx!, qy!, qz!, qw!];
  const corners = [-halfLength, halfLength].map((end) => {
    const corner = rotate(rotation, [end, underside, 0]);
    return position[1] + corner[1] - bumperHeight(position[2] + corner[2] - BUMPER.centerZ);
  });
  const edges = BUMPER_PROFILE.map(([offset, height]) => {
    const edge: Vec3 = [position[0], height, BUMPER.centerZ + offset];
    const local = rotate(conjugate(rotation), sub(edge, position));
    return Math.abs(local[0]) < halfLength ? underside - local[1] : Infinity;
  });
  return Math.min(...corners, ...edges);
}

const cases = (['nothing', 'cone'] as const).flatMap((load) =>
  (['nursery', 'containers'] as const).flatMap((from) =>
    ([1, 0.5] as const).map((speed) => ({ load, from, speed })),
  ),
);

test.each(cases)('crosses from the $from side with $load at speed $speed', async (options) => {
  const { load, from, speed } = options;
  const direction = from === 'nursery' ? -1 : 1;
  const heading = (-direction * Math.PI) / 2;
  const z = BUMPER.centerZ - direction * 0.9;
  const world = await PhysicsWorld.create({
    pieces: load === 'cone' ? [standing('cone', X, z + direction * REACH)] : [],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: X, z, heading } }],
  });
  let lowest = Infinity;
  const pilot = new Pilot(world, 'blue', () => (lowest = Math.min(lowest, clearance(world))));
  if (load === 'cone') {
    pilot.goTo('pickup-cone');
    pilot.setGrip(true);
  }
  pilot.goTo('carry');
  const beyond = () => (pilot.robot.position[2] - BUMPER.centerZ) * direction;
  let seconds = 0;
  while (beyond() < 0.4 && seconds < 5) {
    pilot.drive(0.1, speed);
    seconds += 0.1;
  }
  pilot.wait(0.5);
  expect(beyond()).toBeGreaterThan(0.4);
  expect(seconds).toBeLessThan(speed === 1 ? 1.6 : 2.6);
  expect(lowest).toBeGreaterThan(0.005);
  expect(tiltAngle(pilot.robot.rotation)).toBeLessThan(0.02);
  expect(Math.abs(headingOf(pilot.robot.rotation) - heading)).toBeLessThan(0.06);
  if (load === 'cone') {
    const { position, rotation } = world.observe().pieces[0]!;
    expect(Math.hypot(...sub(position, pilot.robot.toolPoint))).toBeLessThan(0.045);
    expect(tiltAngle(rotation)).toBeLessThan(0.12);
    expect(touches(world, 'piece:0', 'robot:blue:mechanism')).toBe(true);
  }
  world.dispose();
});
