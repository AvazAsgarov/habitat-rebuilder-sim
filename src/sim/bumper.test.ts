import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import {
  conjugate,
  headingOf,
  rotate,
  sub,
  tiltAngle,
  wrapAngle,
  type Quat,
  type Vec3,
} from '../shared/math';
import { BUMPER, BUMPER_PROFILE } from '../spec/field';
import { collect, loadAhead, Pilot } from './testing';
import { PhysicsWorld } from './world';

/** The lane between nursery and field border. */
const X = -1;
/** On the flat mat, m/s. */
const TOP_SPEED = 1.49;
/** The bars of the frame: the lowest part of it, which must stay clear of the bumper. */
const bars = ROBOTS[0]!.parts[0]!.colliders.flatMap(({ shape, at }) =>
  shape.type === 'box'
    ? [{ under: at[1] - shape.size[1] / 2, end: at[0] + shape.size[0] / 2 }]
    : [],
);
const underside = Math.min(...bars.map(({ under }) => under));
const halfLength = Math.max(...bars.map(({ end }) => end));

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

/** Height of the frame's underside over the bumper while the robot crosses it straight. */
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

const cases = ROBOTS.flatMap((robot) =>
  (['empty', 'loaded'] as const).flatMap((load) =>
    ([1, 0.5] as const).map((speed) => ({ name: robot.name, robot, load, speed })),
  ),
);

test.each(cases)('$name crosses there and back $load at speed $speed', async (options) => {
  const { robot, load, speed } = options;
  const start = { x: X, z: BUMPER.centerZ + 1.3, heading: Math.PI / 2 };
  const world = await PhysicsWorld.create({
    pieces: load === 'loaded' ? loadAhead(robot, start) : [],
    robots: [{ team: 'blue', robotId: robot.id, pose: start }],
  });
  let lowest = Infinity;
  const pilot = new Pilot(world);
  if (load === 'loaded') collect(pilot, robot);
  else pilot.goTo('carry');

  for (const direction of [-1, 1]) {
    const heading = (-direction * Math.PI) / 2;
    pilot.turnTo(heading);
    const beyond = () => (pilot.robot.position[2] - BUMPER.centerZ) * direction;
    const from = beyond();
    let seconds = 0;
    while (beyond() < 0.4 && seconds < 5) {
      pilot.step(speed);
      lowest = Math.min(lowest, clearance(world));
      seconds += 1 / world.rate;
    }
    pilot.wait(0.5);
    expect(beyond()).toBeGreaterThan(0.4);
    // On average at least half as fast as on the flat mat.
    expect(seconds).toBeLessThan((0.4 - from) / (speed * TOP_SPEED * 0.5));
    expect(lowest).toBeGreaterThan(0.005);
    expect(tiltAngle(pilot.robot.rotation)).toBeLessThan(0.02);
    expect(Math.abs(wrapAngle(headingOf(pilot.robot.rotation) - heading))).toBeLessThan(0.06);

    const { pieces, contacts } = world.observe();
    const { toolPoint } = pilot.robot;
    for (const { id, position, rotation } of pieces) {
      expect(position[1], 'still in the claw').toBeGreaterThan(toolPoint[1] - 0.02);
      const aside = Math.hypot(position[0] - toolPoint[0], position[2] - toolPoint[2]);
      expect(aside).toBeLessThan(0.03);
      expect(tiltAngle(rotation)).toBeLessThan(0.2);
      const refs = contacts.filter(({ a, b }) => a === `piece:${id}` || b === `piece:${id}`);
      expect(refs.length).toBeGreaterThan(0);
    }
  }
  world.dispose();
});
