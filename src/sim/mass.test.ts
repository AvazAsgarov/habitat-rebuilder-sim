/** What the changed mass of foam under a robot may do, and what it must not touch. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../robots';
import { landingPoint } from '../robots/placing';
import { tiltAngle } from '../shared/math';
import { createRandom } from '../shared/random';
import { FIELD_SIZE } from '../spec/field';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';
import { ROBOT, run, standing } from './testing';
import { IDLE, type PieceStart, type WorldSetup } from './types';
import { PhysicsWorld } from './world';

const Z = 0.9;
const { wheels } = getRobot(ROBOT);

const start = async (
  pieces: readonly PieceStart[],
  robots: WorldSetup['robots'],
  pose: 'carry' | 'pickup-cone' = 'carry',
): Promise<PhysicsWorld> => {
  const world = await PhysicsWorld.create({ pieces, robots });
  run(world, 1, { ...IDLE, pose });
  return world;
};

const blueAt = (x: number, robotId = ROBOT) =>
  ({ team: 'blue', robotId, pose: { x, z: Z, heading: 0 } }) as const;

/** Momentum of a whole robot along x, kg m/s. */
const momentum = (world: PhysicsWorld, robot: number): number => {
  const { bodies, treads } = world['robots'][robot]!.body;
  return [...bodies, ...treads.values()].reduce(
    (sum, { native, velocity }) =>
      sum + velocity[0] / native.GetMotionProperties().GetInverseMass(),
    0,
  );
};

test.each(ROBOTS)(
  '$name gives the other robot only the push that it loses itself',
  async (robot) => {
    const red = {
      team: 'red',
      robotId: ROBOT,
      pose: { x: 0.1, z: Z, heading: Math.PI / 2 },
    } as const;
    const world = await start([], [blueAt(-1.2, robot.id), red], 'pickup-cone');
    let before = 0;
    // Claw first, at full speed, into a robot that stands across its way.
    while (Math.abs(momentum(world, 1)) < 0.1) {
      before = momentum(world, 0);
      world.step({ blue: { ...IDLE, forward: 1 } });
      expect(world.observe().time).toBeLessThan(3);
    }
    expect(before).toBeGreaterThan(5);
    for (let i = 0; i < 24; i++) {
      world.step({ blue: { ...IDLE, forward: 1 } });
      // The wheels add a little while the crash lasts: 40 N for 0.2 s at most.
      expect(momentum(world, 0) + momentum(world, 1)).toBeLessThan(before + (40 * (i + 2)) / 120);
    }
    expect(momentum(world, 0)).toBeLessThan(before * 0.8);
    world.dispose();
  },
);

/** Rows of standing cones, 8 cm apart. */
const heap = (rows: number, columns: readonly number[], x = -0.95): PieceStart[] =>
  Array.from({ length: rows }, (_, row) =>
    columns.map((side) => standing('cone', x + row * 0.08, Z + side)),
  ).flat();

test.each(ROBOTS)('$name hardly feels the cones that it pushes', async ({ id }) => {
  const three = [-0.08, 0, 0.08];
  const speeds: number[] = [];
  for (const cones of [[], heap(1, [0]), heap(1, three), heap(4, three)]) {
    const world = await start(cones, [blueAt(-1.55, id)]);
    // A fifth of the power pushes with about 20 N.
    run(world, 4, { ...IDLE, forward: 0.2 });
    speeds.push(world.observe().robots[0]!.velocity[0]);
    world.dispose();
  }
  const [alone, one, row, block] = speeds as [number, number, number, number];
  expect(one).toBeGreaterThan(alone * 0.98);
  expect(row).toBeGreaterThan(alone * 0.97);
  // Twelve cones weigh 50 g. On the mat they brake with 0.35 N, and before with 20 N.
  expect(block).toBeGreaterThan(alone * 0.9);
});

test.each(ROBOTS)('$name at full power drives through a block of cones', async ({ id }) => {
  const speed = async (cones: readonly PieceStart[]): Promise<number> => {
    const world = await start(cones, [blueAt(-1.35, id)]);
    run(world, 0.9, { ...IDLE, forward: 1 });
    const from = world.observe().robots[0]!.position[0];
    run(world, 0.5, { ...IDLE, forward: 1 });
    const way = world.observe().robots[0]!.position[0] - from;
    world.dispose();
    return way / 0.5;
  };
  const alone = await speed([]);
  // Whether cones get stuck under the frame is a matter of a few millimetres. So several places.
  const lost: number[] = [];
  for (let i = 0; i < 24; i++) {
    const aside = ((i % 12) - 5.5) * 0.006;
    const cones = heap(4, [-0.08 + aside, aside, 0.08 + aside], i < 12 ? -0.75 : -0.74);
    lost.push(1 - (await speed(cones)) / alone);
  }
  // In 96 tries each robot lost 4 to 5 % on average, and up to 44 % once. In version 0.5.0 it was half.
  expect(Math.max(...lost)).toBeLessThan(0.5);
  expect(lost.reduce((sum, share) => sum + share, 0) / lost.length).toBeLessThan(0.2);
});

test.each(ROBOTS)('$name hardly feels a cone that slides along the wall', async ({ id }) => {
  const wall = FIELD_SIZE / 2;
  const pose = { x: -1.3, z: wall - 0.227, heading: 0 };
  const ways: number[] = [];
  for (const cones of [0, 1, 3]) {
    const atWall = Array.from({ length: cones }, (_, i) =>
      standing('cone', -0.55 + 0.08 * i, wall - CONE.radius - 0.001),
    );
    const world = await start(atWall, [{ team: 'blue', robotId: id, pose }]);
    run(world, 2, { ...IDLE, forward: 0.5 });
    ways.push(world.observe().robots[0]!.position[0] - pose.x);
    world.dispose();
  }
  const [alone, one, three] = ways as [number, number, number];
  // Nothing is behind such a cone. When it counted as jammed, one took more than a third of the way.
  expect(one).toBeGreaterThan(alone * 0.98);
  expect(three).toBeGreaterThan(alone * 0.97);
});

test('a cone that comes free gets light again in small steps', async () => {
  const wall = FIELD_SIZE / 2;
  const world = await start([standing('cone', wall - 0.05, Z)], [blueAt(wall - 0.6)]);
  const [cone] = world['pieces'];
  const mass = (): number => 1 / cone!.native.GetMotionProperties().GetInverseMass();
  const own = mass();
  const masses: number[] = [];
  const drive = (seconds: number, forward: number): void => {
    for (let i = 0; i < seconds * world.rate; i++) {
      world.step({ blue: { ...IDLE, forward } });
      masses.push(mass());
    }
  };
  drive(1.5, 0.5);
  // Between the robot and the wall it counts as much more than its 4 g.
  expect(Math.max(...masses)).toBeGreaterThan(100 * own);
  // Going back in time from here must not keep that.
  const saved = world.save();
  drive(1, -0.5);
  expect(mass()).toBeCloseTo(own, 6);
  // At once it would keep the pushes of the heavy cone and fly off.
  masses.slice(1).forEach((now, i) => expect(now).toBeGreaterThan(masses[i]! * 0.499));
  const free = world.save();
  world.restore(saved);
  world.restore(free);
  world.step({});
  expect(mass()).toBeCloseTo(own, 6);
  world.dispose();
});

/** Four pieces in a row at the outer wall: how far from it, and how far beside the way of the robot. */
const ROWS = {
  'blocks and cones': [
    ['block', 0.045, -0.012],
    ['block', 0.121, 0.006],
    ['cone', 0.199, 0.007],
    ['cone', 0.277, 0.021],
  ],
  cones: [
    ['cone', 0.045, 0.01],
    ['cone', 0.123, -0.011],
    ['cone', 0.2, 0.019],
    ['cone', 0.275, 0.018],
  ],
} as const;

test.each(
  ROBOTS.flatMap(({ name, id }) =>
    (['blocks and cones', 'cones'] as const).map((row) => ({ name, id, row })),
  ),
)('$name does not push a row of $row through the wall', async ({ id, row }) => {
  const wall = FIELD_SIZE / 2;
  const pieces = ROWS[row].map(([kind, away, aside]) => standing(kind, wall - away, Z + aside));
  // Backwards, with the wide frame ahead.
  const pose = { x: wall - 0.81, z: Z, heading: Math.PI };
  const world = await start(pieces, [{ team: 'blue', robotId: id, pose }]);
  let [inWall, longest] = [0, 0];
  for (let i = 0; i < 3 * world.rate; i++) {
    world.step({ blue: { ...IDLE, forward: -0.4 } });
    const depth =
      Math.max(
        ...world['pieceOutlines'](() => true)
          .flat()
          .map(([x]) => x),
      ) - wall;
    // A fast piece gets into the wall for a few steps. It must not stay there or get out behind it.
    inWall = depth > 0.004 ? inWall + 1 : 0;
    longest = Math.max(longest, inWall);
  }
  expect(longest).toBeLessThan(10);
  expect(world.returned).toBe(0);
  world.dispose();
});

/** Two robots drive at each other, with a row of pieces between them: how far each stands beside the line, mm. */
const BETWEEN = [
  {
    title: 'two robots do not push the pieces between them into each other',
    row: [
      ['block', 2],
      ['cone', -2],
      ['cone', 1],
    ],
    z: Z,
    blue: { robotId: 'tree-lifter', heading: Math.PI, forward: -0.68 },
    red: { robotId: 'class-bot-plus', heading: Math.PI, forward: 0.41 },
  },
] as const;

interface Squeeze {
  readonly row: readonly (readonly [kind: PieceKind, side: number])[];
  readonly z: number;
  readonly blue: { readonly robotId: string; readonly heading: number; readonly forward: number };
  readonly red: Squeeze['blue'];
}

/** The most steps in a row in which a piece is inside another one or the mat. */
async function longestInside({ row, z, blue, red }: Squeeze): Promise<number> {
  const pieces = row.map(([kind, side], i) =>
    standing(kind, (i - (row.length - 1) / 2) * 0.078, z + side / 1000),
  );
  const world = await PhysicsWorld.create({
    pieces,
    robots: [
      { team: 'blue', robotId: blue.robotId, pose: { x: -0.95, z, heading: blue.heading } },
      { team: 'red', robotId: red.robotId, pose: { x: 0.95, z, heading: red.heading } },
    ],
  });
  // Robots press a dent into foam. Pieces never may be inside each other or the mat for long.
  const contacts = world['contacts'];
  const handle = contacts['handle'].bind(contacts);
  let isInside = false;
  contacts['handle'] = (a, b, manifold, settings) => {
    handle(a, b, manifold, settings);
    const isFoam = [a, b].every(({ ref }) => ref === 'mat' || ref.startsWith('piece'));
    if (isFoam && manifold.mPenetrationDepth > 0.004) isInside = true;
  };
  let [inRow, longest] = [0, 0];
  for (let i = 0; i < 4 * world.rate; i++) {
    isInside = false;
    const isDriving = i > world.rate;
    const order = (forward: number) => ({
      ...IDLE,
      pose: i === 0 ? ('carry' as const) : null,
      forward: isDriving ? forward : 0,
    });
    world.step({ blue: order(blue.forward), red: order(red.forward) });
    inRow = isInside ? inRow + 1 : 0;
    longest = Math.max(longest, inRow);
  }
  world.dispose();
  return longest;
}

test.each(BETWEEN)('$title', async (squeeze) => {
  expect(await longestInside(squeeze)).toBeLessThan(10);
});

/**
 * How one row falls is chance: up to 16 steps in 60 rows. So this looks at the average of many.
 * Without the rule for a piece between two robots the average is 12 steps, and the worst row has 32.
 */
test('two robots along a wall do not either', { timeout: 60_000 }, async () => {
  const random = createRandom(2);
  const longest: number[] = [];
  for (let round = 0; round < 12; round++) {
    const row = [10, 4, 11, -14, 3].map(
      (side) => [random() < 0.7 ? 'cone' : 'block', side + 8 * (random() - 0.5)] as const,
    );
    longest.push(
      await longestInside({
        row,
        z: FIELD_SIZE / 2 - 0.24,
        blue: { robotId: 'class-bot-plus', heading: Math.PI, forward: -0.78 },
        red: { robotId: 'class-bot-plus', heading: 0, forward: -0.84 },
      }),
    );
  }
  expect(longest.reduce((sum, steps) => sum + steps) / longest.length).toBeLessThan(10);
});

test('a piece that the robot touches already counts the same in all its contacts', async () => {
  const ahead = landingPoint(getRobot(ROBOT))[0];
  const row = [-0.07, 0, 0.07].map((side) => standing('block', -0.8 + ahead, Z + side));
  const world = await start(row, [blueAt(-0.8)]);
  const contacts = world['contacts'];
  const handle = contacts['handle'].bind(contacts);
  const isAtRobot = (piece: string): boolean =>
    before.some(({ a, b }) => (a === piece && isRobot(b)) || (b === piece && isRobot(a)));
  const isRobot = (ref: string): boolean => ref.startsWith('robot');
  let before = world.observe().contacts;
  const shares = { first: [] as number[], later: [] as number[] };
  contacts['handle'] = (a, b, manifold, settings) => {
    handle(a, b, manifold, settings);
    for (const [{ ref }, other, share] of [
      [a, b, settings.mInvMassScale1],
      [b, a, settings.mInvMassScale2],
    ] as const) {
      if (!ref.startsWith('piece') || !isRobot(other.ref)) continue;
      shares[isAtRobot(ref) ? 'later' : 'first'].push(share);
    }
  };
  for (let i = 0; i < 4 * world.rate; i++) {
    const pose = i === 0 ? 'pickup-block' : null;
    world.step({ blue: { ...IDLE, pose, forward: i > 2 * world.rate ? 0.6 : 0 } });
    before = world.observe().contacts;
  }
  // Where a part of the robot lands on it, it counts more at once.
  expect(Math.min(...shares.first)).toBeLessThan(0.5);
  expect(shares.later.length).toBeGreaterThan(100);
  expect(Math.min(...shares.later)).toBe(1);
  world.dispose();
});

test('a wheel that pushes hard against a block climbs it', async () => {
  const ahead = wheels[0]!.at[0] + 0.0795;
  const world = await start([standing('block', -1 + ahead, Z + wheels[0]!.at[2])], [blueAt(-1)]);
  let tilt = 0;
  for (let i = 0; i < 1.5 * world.rate; i++) {
    world.step({ blue: { ...IDLE, forward: 1 } });
    tilt = Math.max(tilt, tiltAngle(world.observe().robots[0]!.rotation));
    expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(BLOCK.height / 2 - 0.002);
  }
  // One wheel up on 25 mm of foam, over a track of 370 mm.
  expect(tilt).toBeGreaterThan(0.05);
  world.dispose();
});

test('a claw in a heap does not soften the block under a wheel', async () => {
  const [wheel] = wheels;
  const from = [-0.8 + wheel!.at[0], Z + wheel!.at[2]] as const;
  const to = [-0.42, Z] as const;
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (2 * BLOCK.radius));
  const direction = Math.atan2(to[1] - from[1], to[0] - from[0]);
  // A row of touching blocks from under the wheel to the claw.
  const row = Array.from({ length: steps + 1 }, (_, i) => {
    const way = i * 2 * BLOCK.radius;
    return standing(
      'block',
      from[0] + way * Math.cos(direction),
      from[1] + way * Math.sin(direction),
    );
  });
  const world = await PhysicsWorld.create({ pieces: row, robots: [blueAt(-0.8)] });
  const lifted = { position: [-0.8, BLOCK.height + 0.001, Z], rotation: [0, 0, 0, 1] } as const;
  world['robots'][0]!.body.carry(lifted, []);
  for (let i = 0; i < 3 * world.rate; i++) {
    world.step({ blue: { ...IDLE, pose: i === 0 ? 'pickup-block' : null } });
    expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(BLOCK.height / 2 - 0.001);
  }
  world.dispose();
});
