/** A hard crash breaks something, and nothing else does. */
import { afterEach, describe, expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../robots';
import { POSES, type PoseName } from '../robots/types';
import { add, headingOf, scale } from '../shared/math';
import { BUMPER, FIELD_SIZE, type StartPose } from '../spec/field';
import { HIT } from '../spec/strength';
import { chainOf } from './robot/chains';
import { addPushes, HitCounter, NO_PUSH, type Push } from './robot/hits';
import { collect, loadAhead, Pilot, touches } from './testing';
import { IDLE, type Damage, type RobotStart, type WorldSetup } from './types';
import { PhysicsWorld } from './world';

const CALM = 0.6;
const FULL = 1;
/** 1.5 m in front of the right wall, away from the bumper and the nurseries. */
const TO_WALL: StartPose = { x: FIELD_SIZE / 2 - 1.8, z: 1, heading: 0 };

const alone = (robotId: string, pose: StartPose = TO_WALL): RobotStart[] => [
  { team: 'blue', robotId, pose },
];
const worlds: PhysicsWorld[] = [];
async function make(
  robots: readonly RobotStart[],
  { pieces = [], breakdowns = true }: Partial<WorldSetup> = {},
): Promise<PhysicsWorld> {
  const world = await PhysicsWorld.create({ pieces, robots, breakdowns });
  worlds.push(world);
  return world;
}
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});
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
      const { drivetrain, mechanism } = robot!['hits']!.save().recent.reduce(addPushes, NO_PUSH);
      hand = Math.max(hand, Math.hypot(...mechanism));
      base = Math.max(base, Math.hypot(drivetrain[0], drivetrain[2]));
    });
    for (const pose of ['pickup-block', 'carry', 'place-cone', 'carry'] as const) pilot.goTo(pose);
    pilot.drive(1, 0, 1);
    pilot.drive(0.5, 1);
    pilot.drive(0.5, -1);
    pilot.setGrip(true);
    pilot.setGrip(false);
    // Nothing touches the arm. The floor pushes the wheels with what friction allows, and with more
    // for a moment when the robot rocks down on them.
    expect(hand).toBeLessThan(0.015);
    expect(base).toBeLessThan(0.35);
    expect(damageOf(world)).toEqual({ hardHits: 0, hitAgo: null, broken: [], worn: [] });
  });

  test('at full speed with its back into a wall one chain jumps off', async () => {
    const { hardHits, broken } = damageOf(await crash(id, -FULL));
    expect(hardHits).toBe(1);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toMatch(/chain/);
  });

  test('at calm speed with its back into a wall it gets a warning', async () => {
    expect(damageOf(await crash(id, -CALM))).toMatchObject({ hardHits: 1, broken: [], worn: [] });
  });

  test('ahead into a wall it takes a hard hit at full speed only', async () => {
    // Behind a raised arm the base of some robots stops softly: they get away with a warning.
    expect(damageOf(await crash(id, FULL)).hardHits).toBe(1);
    expect(damageOf(await crash(id, CALM)).broken).toEqual([]);
  });

  test('with its hand down it breaks the hand, but not at calm speed', async () => {
    const calm = await crash(id, CALM, 'pickup-block');
    expect(damageOf(calm)).toMatchObject({ hardHits: 1, broken: [] });
    const full = await crash(id, FULL, 'pickup-block');
    expect(damageOf(full).broken).toContain('hand');
  });

  test('pulled in, its hand is safe at full speed', async () => {
    expect(damageOf(await crash(id, FULL, 'carry')).broken).not.toContain('hand');
  });

  test('a rescue repairs it, and the match goes on with what broke before', async () => {
    const world = await crash(id, -FULL);
    world.rescue('blue');
    const pilot = new Pilot(world);
    pilot.wait(4.9);
    expect(damageOf(world).broken).toHaveLength(1);
    pilot.wait(0.2);
    expect(damageOf(world)).toMatchObject({ hardHits: 1, broken: [] });
    expect(damageOf(world).worn).toHaveLength(1);
    const before = pilot.robot.position[0];
    pilot.drive(1, 0.5);
    expect(before - pilot.robot.position[0]).toBeGreaterThan(0.3);
  });

  test('a broken hand lets go of its load and cannot take it again', async () => {
    const start = { ...TO_WALL, x: 0 };
    const robot = getRobot(id);
    const pieces = loadAhead(robot, start);
    const world = await make(alone(id, start), { pieces });
    const pilot = new Pilot(world);
    collect(pilot, robot);
    const held = () => {
      const [x, , z] = pilot.robot.toolPoint;
      const { pieces } = world.observe();
      return pieces.filter(({ position: [px, , pz] }) => Math.hypot(px - x, pz - z) < 0.1).length;
    };
    pilot.drive(0.5, -0.5);
    expect(held()).toBe(pieces.length);
    breakParts(world, ['hand']);
    pilot.wait(1);
    pilot.drive(1, -0.5);
    // A rubber band keeps the arms of the tube shut, so its load stays inside.
    expect(held()).toBe(robot.gripper.closedByBand ? pieces.length : 0);
    const fingers = robot.gripper.joints.map((joint) => pilot.robot.joints[joint]!.position);
    pilot.setGrip(false);
    pilot.setGrip(true);
    robot.gripper.joints.forEach((joint, i) => {
      expect(Math.abs(pilot.robot.joints[joint]!.position - fingers[i]!)).toBeLessThan(0.004);
    });
  });
});

/** Every place where a robot holds its hand in front of itself, low and high. */
const HELD_OUT = POSES.filter((pose) => pose !== 'start' && pose !== 'carry');

// How hard each of them hits is in docs/design/physics-notes.md.
test.each(ROBOTS)('at calm speed $name breaks nothing, wherever its hand is', async ({ id }) => {
  for (const pose of HELD_OUT) {
    expect(damageOf(await crash(id, CALM, pose)).broken, pose).toEqual([]);
  }
});

test.each([
  ['Tree Lifter', ['hand']],
  ['Roller Tube', ['hand']],
  // With its arm up this robot tips forward, and that takes a part of the blow.
  ['Class Bot Plus', []],
] as const)('at full speed with its hand high %s breaks %j', async (name, broken) => {
  const { id } = ROBOTS.find((robot) => robot.name === name)!;
  for (const pose of ['place-2', 'place-cone'] as const) {
    expect(damageOf(await crash(id, FULL, pose)).broken, pose).toEqual(broken);
  }
});

const breakParts = (world: PhysicsWorld, broken: Damage['broken']): void => {
  const hits = world['robots'][0]!['hits']!;
  hits.load({ ...hits.save(), broken, worn: broken });
};

const SIDES = [
  ['left', 1],
  ['right', -1],
] as const;
const chainsOf = <Side extends 'left' | 'right'>(side: Side) =>
  [`${side}-front-chain`, `${side}-rear-chain`] as const;

// A robot that starts leans on the wheels behind: those ahead have little grip to lose.
test.each(
  SIDES.flatMap(([side, way]) => [
    [`${side}-rear-chain`, 'ahead', way, 1] as const,
    [`${side}-front-chain`, 'backwards', way, -1] as const,
  ]),
)('without its %s it pulls to that side at full power %s', async (chain, _, way, direction) => {
  const turned = async (power: number) => {
    const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, x: -direction }));
    breakParts(world, [chain]);
    const pilot = new Pilot(world);
    pilot.drive(1, direction * power);
    expect(Math.abs(pilot.robot.position[0] + direction)).toBeGreaterThan(0.6);
    return way * direction * headingOf(pilot.robot.rotation);
  };
  expect(await turned(FULL)).toBeGreaterThan(0.3);
  expect(Math.abs(await turned(CALM))).toBeLessThan(0.15);
});

test.each(SIDES)('without its %s chains a robot turns to that side', async (side, way) => {
  const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, x: 0 }));
  breakParts(world, chainsOf(side));
  const pilot = new Pilot(world);
  pilot.drive(1, 0.5);
  const { rotation, drive } = pilot.robot;
  expect(way * headingOf(rotation)).toBeGreaterThan(0.3);
  // The referee sees what the motors really do.
  expect(drive).toEqual({ forward: 0.25, turn: way * 0.25 });
});

test('without any chain it stays where it is', async () => {
  const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, x: 0 }));
  breakParts(
    world,
    SIDES.flatMap(([side]) => chainsOf(side)),
  );
  const pilot = new Pilot(world);
  pilot.drive(1, 1);
  expect(Math.abs(pilot.robot.position[0])).toBeLessThan(0.01);
});

/** Watches a robot and tells in the end which chain its hardest push would take if it were harder. */
class BlowWatcher {
  private hardest: Push = NO_PUSH;

  look(world: PhysicsWorld): void {
    const push = world['robots'][0]!['hits']!.save().recent.reduce(addPushes, NO_PUSH);
    if (strength(push) > strength(this.hardest)) this.hardest = push;
  }

  /** Null when nothing really hit the drive base: its own motors push with up to half a warning. */
  get chain(): string | null {
    if (strength(this.hardest) < 0.6 * HIT.drivetrain.hard) return null;
    const times = (1.1 * HIT.drivetrain.harm) / strength(this.hardest);
    const hits = new HitCounter(120);
    hits.step({
      drivetrain: scale(this.hardest.drivetrain, times),
      mechanism: [0, 0, 0],
      turn: this.hardest.turn * times,
    });
    return hits.broken.join();
  }
}
const strength = ({ drivetrain: [x, , z] }: Push): number => Math.hypot(x, z);

describe.each(ROBOTS)('$name', ({ id, wheels }) => {
  test.each(wheels.map((wheel) => [chainOf(wheel), wheel] as const))(
    'the corner next to the %s hits the wall: that chain is in danger',
    async (chain, { at: [x, , z] }) => {
      const ahead = x > 0;
      // Turned a little, so that this corner comes first.
      const heading = (ahead ? 0 : Math.PI) + Math.sign(x) * Math.sign(z) * 0.3;
      const world = await make(alone(id, { ...TO_WALL, heading }));
      const blows = new BlowWatcher();
      const pilot = new Pilot(world, 'blue', () => blows.look(world));
      pilot.goTo('carry');
      // Not longer: nothing here keeps a robot at a wall from rearing up, and its fall is a blow too.
      pilot.drive(1.6, ahead ? FULL : -FULL);
      expect(blows.chain).toBe(chain);
    },
  );

  test.each(wheels.map((wheel) => [chainOf(wheel), wheel] as const))(
    'another robot rams the side next to the %s: that chain is in danger',
    async (chain, { at: [x, , z] }) => {
      const side = Math.sign(z);
      const world = await make([
        { team: 'blue', robotId: id, pose: { x: 0, z: 1, heading: Math.PI / 2 } },
        {
          team: 'red',
          robotId: ROBOTS[0]!.id,
          pose: { x: side * 1.3, z: 1 - 1.2 * x, heading: side > 0 ? 0 : Math.PI },
        },
      ]);
      const blows = new BlowWatcher();
      for (let i = 0; i < 1.5 * world.rate; i++) {
        world.step({ blue: IDLE, red: { ...IDLE, forward: -FULL } });
        blows.look(world);
      }
      expect(blows.chain).toBe(chain);
    },
  );
});

/** Class Bot Plus and Tree Lifter, 2 m apart, drive back to back into each other. */
async function meetBackwards(power: number, before: (world: PhysicsWorld) => void = () => {}) {
  const world = await make([
    { team: 'blue', robotId: ROBOTS[0]!.id, pose: { x: -1, z: 1, heading: Math.PI } },
    { team: 'red', robotId: ROBOTS[1]!.id, pose: { x: 1, z: 1, heading: 0 } },
  ]);
  before(world);
  const command = { ...IDLE, forward: -power };
  let hasMet = false;
  for (let i = 0; i < 3 * world.rate; i++) {
    world.step({ blue: command, red: command });
    hasMet ||= touches(world, 'robot:blue:drivetrain', 'robot:red:drivetrain');
  }
  return { blue: damageOf(world, 0), red: damageOf(world, 1), hasMet };
}

test('both robots break when they meet back to back at full speed', async () => {
  const { blue, red } = await meetBackwards(FULL);
  expect(blue.broken).toHaveLength(1);
  expect(red.broken).toHaveLength(1);
});

test('the same crash does nothing to a robot in the hands of its team', async () => {
  const { blue, hasMet } = await meetBackwards(FULL, (world) => world.rescue('blue'));
  expect(hasMet).toBe(true);
  expect(blue).toMatchObject({ hardHits: 0, broken: [] });
});

test('the setting changes nothing until something breaks', async () => {
  const play = async (breakdowns: boolean) => {
    const world = await make(alone(ROBOTS[0]!.id, { ...TO_WALL, heading: Math.PI }), {
      breakdowns,
    });
    const pilot = new Pilot(world);
    pilot.goTo('carry');
    pilot.drive(2.5, -CALM);
    const places = [...world.frame().robots[0]!];
    const { damage } = pilot.robot;
    return { places, damage };
  };
  const [without, with_] = [await play(false), await play(true)];
  expect(without.damage).toBeNull();
  expect(with_.damage!.hardHits).toBe(1);
  expect(with_.places).toEqual(without.places);
});

test('a moment saved between crash and repair goes on in the same way', async () => {
  const world = await crash(ROBOTS[0]!.id, -FULL);
  const pilot = new Pilot(world);
  const saved = world.save();
  const goOn = () => {
    // Away from the wall in a curve, a repair, and back into the wall.
    pilot.drive(1, 0.6);
    world.rescue('blue');
    pilot.wait(6);
    pilot.turnTo(Math.PI);
    pilot.drive(2.5, -FULL);
    return { places: [...world.frame().robots[0]!], damage: damageOf(world) };
  };
  const first = goOn();
  expect(first.damage.hardHits).toBeGreaterThan(1);
  world.restore(saved);
  expect(damageOf(world).broken).toHaveLength(1);
  expect(goOn()).toEqual(first);
});

test.each(ROBOTS)('$name crosses the bumper with its load far from a warning', async (robot) => {
  const start: StartPose = { x: -1.2, z: 1, heading: 0 };
  const world = await make(alone(robot.id, start), { pieces: loadAhead(robot, start) });
  // The hardest push so far, as a share of what gives a warning.
  let hardest = 0;
  const pilot = new Pilot(world, 'blue', () => {
    const { recent } = world['robots'][0]!['hits']!.save();
    const sum = (part: 'drivetrain' | 'mechanism') =>
      recent.map((push) => push[part]).reduce(add, [0, 0, 0]);
    const [x, , z] = sum('drivetrain');
    hardest = Math.max(
      hardest,
      Math.hypot(x, z) / HIT.drivetrain.hard,
      Math.hypot(...sum('mechanism')) / HIT.mechanism.hard,
    );
  });
  collect(pilot, robot);
  const loaded = world.save();
  let overall = 0;
  for (const [way, power, slant] of crossings) {
    const how = `${way === 1 ? 'front' : 'back'} first, power ${power}, slant ${slant}`;
    world.restore(loaded);
    pilot.park([-0.9, BUMPER.centerZ + 1.1]);
    pilot.turnTo((way * Math.PI) / 2 + slant);
    hardest = 0;
    for (let i = 0; i < 4 * world.rate && pilot.robot.position[2] > BUMPER.centerZ - 0.6; i++) {
      pilot.step(way * power);
    }
    expect(pilot.robot.position[2], how).toBeLessThan(BUMPER.centerZ - 0.5);
    // Measured: up to 0.76. Students cross about 30 times in a match.
    expect(hardest, how).toBeLessThan(0.85);
    overall = Math.max(overall, hardest);
    expect(damageOf(world), how).toMatchObject({ hardHits: 0, broken: [] });
  }
  // The bumper was really felt.
  expect(overall).toBeGreaterThan(0.4);
});
const crossings = ([1, -1] as const).flatMap((way) =>
  ([CALM, FULL] as const).flatMap((power) =>
    [0, 0.2, 0.35].map((slant) => [way, power, slant] as const),
  ),
);
