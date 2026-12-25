import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { fromHeading, rotate, scale } from '../shared/math';
import { createWorld } from '../sim';
import type { RobotState } from '../sim/types';
import { BUMPER, FIELD_SIZE } from '../spec/field';
import { degrees } from '../spec/units';
import { ArmDriver } from './index';
import { ThrownBack } from './thrown-back';
import type { Action } from './types';

const POSES: Action[] = ['pose:pickup-block', 'pose:carry', 'pose:place-cone'];
const cases = ROBOTS.flatMap((robot) =>
  (['normal', 'full'] as const).flatMap((pace) =>
    POSES.map((pose) => ({ name: robot.name, robot, pace, pose })),
  ),
);

test.each(cases)('$name comes to rest at a wall, $pace, $pose', async ({ robot, pace, pose }) => {
  const start = { x: -FIELD_SIZE / 2 + 0.75, z: 0.9, heading: degrees(178) };
  const world = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: start }],
  });
  const driver = new ArmDriver(robot, 'medium', pace);
  const place = () => world.observe().robots[0]!.position[0];
  /** Holds a key and returns all places on the way, in metres from the middle of the field. */
  const hold = (seconds: number, held: Action[], pressed: Action[] = []) =>
    Array.from({ length: seconds * world.rate }, (_, i) => {
      const input = { held: new Set(held), pressed: new Set(i === 0 ? pressed : []) };
      world.step({ blue: driver.update(input, world.observe().robots[0]!, 1 / world.rate) });
      return place();
    });
  hold(2, [], [pose]);
  hold(4, ['forward']);
  const places = hold(4, ['forward']);
  expect(Math.max(...places) - Math.min(...places)).toBeLessThan(0.005);
  const wall = place();
  hold(0.75, ['back']);
  expect(place() - wall).toBeGreaterThan(0.1);
  world.dispose();
});

/** A robot that looks along x. */
const at = (x: number, speed: number, z = 1) =>
  ({
    position: [x, 0, z],
    velocity: [speed, 0, 0],
    rotation: fromHeading(0),
    footprint: [
      [x - 0.2, z - 0.2],
      [x + 0.2, z + 0.2],
    ],
  }) as unknown as RobotState;

/** Drives on and is thrown back so many times. Returns the power that is left. */
const throwBack = (watch: ThrownBack, times: number, x = 0, z = 1) => {
  let most = 1;
  for (let i = 0; i < times; i++) {
    watch.most(1, at(x, 0.3, z));
    most = watch.most(1, at(x, -0.3, z));
  }
  return most;
};

test('gives a robot that is thrown back again and again little power, and then none', () => {
  const watch = new ThrownBack();
  expect(throwBack(watch, 1)).toBe(1);
  expect(throwBack(watch, 1)).toBe(0.25);
  expect(throwBack(watch, 1)).toBe(0);
  // Still as long as the key is down, and then everything is forgotten.
  expect(watch.most(1, at(0, 0))).toBe(0);
  expect(watch.most(0, at(0, 0))).toBe(1);
  expect(watch.most(1, at(0, 0))).toBe(1);
});

test('gives all power back for the way out, and in another place', () => {
  const watch = new ThrownBack();
  throwBack(watch, 3);
  expect(watch.most(-1, at(0, 0))).toBe(1);
  throwBack(watch, 3);
  expect(watch.most(1, at(0.3, 0))).toBe(1);
});

test('leaves all power to a robot on the bumper, and to one that drives at it', () => {
  const drivesAt = (z: number, degreesFromX: number) => {
    const watch = new ThrownBack();
    const rotation = fromHeading(degrees(degreesFromX));
    const velocity = rotate(rotation, [0.3, 0, 0]);
    let most = 1;
    for (let i = 0; i < 4; i++) {
      watch.most(1, { ...at(0, 0, z), rotation, velocity });
      most = watch.most(1, { ...at(0, 0, z), rotation, velocity: scale(velocity, -1) });
    }
    return most;
  };
  const edge = BUMPER.centerZ + BUMPER.width / 2;
  expect(drivesAt(BUMPER.centerZ, 0)).toBe(1);
  // Its wheels are 20 cm away, but its hand is there already.
  expect(drivesAt(edge + 0.4, 90)).toBe(1);
  // It drives along the bumper, away from it, or something else is in its way.
  expect(drivesAt(edge + 0.4, 0)).toBe(0);
  expect(drivesAt(edge + 0.4, -90)).toBe(0);
  expect(drivesAt(edge + 0.6, 90)).toBe(0);
});

test('does not count a robot that was already rolling back', () => {
  const watch = new ThrownBack();
  for (let i = 0; i < 4; i++) expect(watch.most(1, at(0, -0.3))).toBe(1);
});

test('knows after going back what it knew then', () => {
  const watch = new ThrownBack();
  throwBack(watch, 2);
  watch.most(1, at(0, 0.3));
  const saved = watch.save();
  const goesOn = () => [watch.most(1, at(0.2, -0.3)), watch.most(1, at(0.3, 0))];
  expect(goesOn()).toEqual([0, 1]);
  watch.most(-1, at(1, 0));
  watch.restore(saved);
  expect(goesOn()).toEqual([0, 1]);
});
