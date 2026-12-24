/** A hard crash breaks something, and nothing else does. */
import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { PoseName } from '../robots/types';
import { headingOf } from '../shared/math';
import { BUMPER, FIELD_SIZE, type StartPose } from '../spec/field';
import { collect, loadAhead, Pilot } from './testing';
import type { Damage, RobotStart } from './types';
import { PhysicsWorld } from './world';

const CALM = 0.6;
const FULL = 1;
/** 1.5 m in front of the right wall, away from the bumper and the nurseries. */
const TO_WALL: StartPose = { x: FIELD_SIZE / 2 - 1.8, z: 1, heading: 0 };

const alone = (robotId: string, pose: StartPose = TO_WALL): RobotStart[] => [
  { team: 'blue', robotId, pose },
];
const make = (robots: readonly RobotStart[], breakdowns = true): Promise<PhysicsWorld> =>
  PhysicsWorld.create({ pieces: [], robots, breakdowns });
const damageOf = (world: PhysicsWorld, index = 0): Damage => world.observe().robots[index]!.damage!;

/** Drives into the wall with the arm in a ready position, forwards or backwards. */
async function crash(
  robotId: string,
  power: number,
  pose: PoseName = 'carry',
): Promise<PhysicsWorld> {
  const heading = power > 0 ? 0 : Math.PI;
  const world = await make(alone(robotId, { ...TO_WALL, heading }));
  const pilot = new Pilot(world);
  pilot.goTo(pose);
  pilot.drive(2.5, power);
  return world;
}

describe.each(ROBOTS)('$name', ({ id }) => {
  test('feels no push from its own arm, its motors or a turn', async () => {
    const world = await make(alone(id, { ...TO_WALL, x: 0 }));
    const [robot] = world['robots'];
    let [hand, base] = [0, 0];
    const pilot = new Pilot(world, 'blue', () => {
      const { drivetrain, mechanism } = robot!.body.push(1 / world.rate);
      hand = Math.max(hand, Math.hypot(...mechanism));
      base = Math.max(base, Math.hypot(drivetrain[0], drivetrain[2]));
    });
    for (const pose of ['pickup-block', 'carry', 'place-cone', 'carry'] as const) pilot.goTo(pose);
    pilot.drive(1, 0, 1);
    pilot.drive(0.5, 1);
    pilot.drive(0.5, -1);
    pilot.setGrip(true);
    pilot.setGrip(false);
    // Per step. Nothing touches the arm; the floor pushes the wheels with what friction allows.
    expect(hand).toBeLessThan(0.005);
    expect(base).toBeLessThan(0.1);
    expect(damageOf(world)).toEqual({ hardHits: 0, hitAgo: null, broken: [], worn: [] });
    world.dispose();
  });

  test.each([
    ['ahead', 1],
    ['back', -1],
  ] as const)('at full speed %s into a wall a chain jumps off', async (_, way) => {
    const world = await crash(id, way * FULL);
    const { hardHits, broken } = damageOf(world);
    expect(hardHits).toBe(1);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toMatch(/chain/);
    world.dispose();
  });

  test.each([
    ['ahead', 1],
    ['back', -1],
  ] as const)('at calm speed %s into a wall it only gets a warning', async (_, way) => {
    const world = await crash(id, way * CALM);
    expect(damageOf(world)).toMatchObject({ hardHits: 1, broken: [], worn: [] });
    world.dispose();
  });

  test('with its hand down it breaks the hand, but not at calm speed', async () => {
    const calm = await crash(id, CALM, 'pickup-block');
    expect(damageOf(calm)).toMatchObject({ hardHits: 1, broken: [] });
    calm.dispose();
    const full = await crash(id, FULL, 'pickup-block');
    expect(damageOf(full).broken).toContain('hand');
    full.dispose();
  });

  test('a rescue repairs it, and the match goes on with what broke before', async () => {
    const world = await crash(id, FULL);
    world.rescue('blue');
    const pilot = new Pilot(world);
    pilot.wait(4.9);
    expect(damageOf(world).broken).toHaveLength(1);
    pilot.wait(0.2);
    expect(damageOf(world)).toMatchObject({ hardHits: 1, broken: [] });
    expect(damageOf(world).worn).toHaveLength(1);
    const before = pilot.robot.position[0];
    pilot.drive(1, -0.5);
    expect(before - pilot.robot.position[0]).toBeGreaterThan(0.3);
    world.dispose();
  });

  test('a broken hand lets go of its load and cannot take it again', async () => {
    const start = { ...TO_WALL, x: 0 };
    const pieces = loadAhead(
      ROBOTS.find((robot) => robot.id === id)!,
      start,
    );
    const robots = alone(id, start);
    const world = await PhysicsWorld.create({ pieces, robots, breakdowns: true });
    const robot = ROBOTS.find((candidate) => candidate.id === id)!;
    const pilot = new Pilot(world);
    collect(pilot, robot);
    const held = () => world.observe().pieces.filter(({ position }) => position[1] > 0.12).length;
    expect(held()).toBeGreaterThan(0);
    breakPart(world, 'hand');
    pilot.wait(1.5);
    // A rubber band keeps the arms of the tube shut, so its load stays inside.
    if (robot.gripper.closedByBand) expect(held()).toBe(pieces.length);
    else expect(held()).toBe(0);
    const fingers = robot.gripper.joints.map((joint) => pilot.robot.joints[joint]!.position);
    pilot.setGrip(false);
    pilot.setGrip(true);
    robot.gripper.joints.forEach((joint, i) => {
      expect(Math.abs(pilot.robot.joints[joint]!.position - fingers[i]!)).toBeLessThan(0.004);
    });
    world.dispose();
  });
});

const breakPart = (world: PhysicsWorld, part: Damage['broken'][number]): void => {
  const hits = world['robots'][0]!['hits']!;
  hits.load({ ...hits.save(), broken: [part], worn: [part] });
};

test.each([
  ['left-chain', 1],
  ['right-chain', -1],
] as const)('without its %s a robot drives in a curve to that side', async (chain, way) => {
  const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, x: 0 }));
  breakPart(world, chain);
  const pilot = new Pilot(world);
  pilot.drive(1, 0.5);
  const { rotation, drive } = pilot.robot;
  expect(way * headingOf(rotation)).toBeGreaterThan(0.3);
  // The referee sees what the motors really do.
  expect(drive).toEqual({ forward: 0.25, turn: way * 0.25 });
  world.dispose();
});

test('without both chains it stays where it is', async () => {
  const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, x: 0 }));
  const hits = world['robots'][0]!['hits']!;
  hits.load({ ...hits.save(), broken: ['left-chain', 'right-chain'] });
  const pilot = new Pilot(world);
  pilot.drive(1, 1);
  expect(Math.abs(pilot.robot.position[0])).toBeLessThan(0.01);
  world.dispose();
});

test('both robots break when they meet head-on', async () => {
  const world = await make([
    { team: 'blue', robotId: ROBOTS[0]!.id, pose: { x: -1, z: 1, heading: 0 } },
    { team: 'red', robotId: ROBOTS[1]!.id, pose: { x: 1, z: 1, heading: Math.PI } },
  ]);
  const ahead = { forward: 1, turn: 0, pose: null, jog: {}, grip: false } as const;
  for (let i = 0; i < 2 * world.rate; i++) world.step({ blue: ahead, red: ahead });
  for (const index of [0, 1]) expect(damageOf(world, index).broken).not.toEqual([]);
  world.dispose();
});

test('a robot in the hands of its team takes no harm', async () => {
  const world = await make([
    { team: 'blue', robotId: ROBOTS[0]!.id, pose: { x: 0, z: 1, heading: 0 } },
    { team: 'red', robotId: ROBOTS[0]!.id, pose: { x: 1.4, z: 1, heading: Math.PI } },
  ]);
  world.rescue('blue');
  const ahead = { forward: 1, turn: 0, pose: null, jog: {}, grip: false } as const;
  for (let i = 0; i < 2 * world.rate; i++) world.step({ red: ahead });
  expect(damageOf(world, 0).hardHits).toBe(0);
  expect(damageOf(world, 1).hardHits).toBeGreaterThan(0);
  world.dispose();
});

test('the setting changes nothing until something breaks', async () => {
  const drive = async (breakdowns: boolean) => {
    const world = await make(alone(ROBOTS[0]!.id), breakdowns);
    const pilot = new Pilot(world);
    pilot.goTo('carry');
    pilot.drive(2, CALM, 0.05);
    const places = [...world.frame().robots[0]!];
    const { damage } = pilot.robot;
    world.dispose();
    return { places, damage };
  };
  const [without, with_] = [await drive(false), await drive(true)];
  expect(without.damage).toBeNull();
  expect(with_.damage!.hardHits).toBe(1);
  expect(with_.places).toEqual(without.places);
});

test('a moment saved between crash and repair goes on in the same way', async () => {
  const world = await crash(ROBOTS[0]!.id, FULL);
  const pilot = new Pilot(world);
  const saved = world.save();
  const goOn = () => {
    pilot.drive(1, -0.6);
    world.rescue('blue');
    pilot.wait(6);
    pilot.drive(1.5, 1);
    return { places: [...world.frame().robots[0]!], damage: damageOf(world) };
  };
  const first = goOn();
  expect(first.damage.hardHits).toBeGreaterThan(1);
  world.restore(saved);
  expect(damageOf(world).broken).toHaveLength(1);
  expect(goOn()).toEqual(first);
  world.dispose();
});

const crossings = ROBOTS.flatMap(({ id, name }) =>
  ([CALM, FULL] as const).flatMap((power) =>
    ([1, -1] as const).map((way) => ({ id, name, power, way, end: way === 1 ? 'front' : 'back' })),
  ),
);
test.each(crossings)(
  '$name crosses the bumper $end first with $power power, unharmed',
  async (crossing) => {
    const { id, power, way } = crossing;
    for (const slant of [0, 0.2, 0.45]) {
      const heading = (way * Math.PI) / 2 + slant;
      const world = await make(alone(id, { x: -0.9, z: BUMPER.centerZ + 0.9, heading }));
      const pilot = new Pilot(world);
      pilot.goTo('carry');
      for (let i = 0; i < 4 * world.rate && pilot.robot.position[2] > BUMPER.centerZ - 0.6; i++) {
        pilot.step(way * power);
      }
      expect(pilot.robot.position[2]).toBeLessThan(BUMPER.centerZ - 0.5);
      expect(damageOf(world)).toMatchObject({ hardHits: 0, broken: [] });
      world.dispose();
    }
  },
);
