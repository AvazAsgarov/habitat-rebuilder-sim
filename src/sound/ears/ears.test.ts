/** What can be heard of a robot and of the pieces, in the same world in which the game is played. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { BUMPER, CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { standing } from '../../sim/testing';
import { DRIVE_TRAIN } from '../gears';
import { blowDb, bumperDb, motorDb, rollDb, slipDb } from '../levels';
import { LoadEar } from './load';
import { onceCrashed, type Blow } from './robot-ears';
import { Hall } from './testing';

const FREE = { x: 0, z: 1, heading: 0 };
/** Quieter than this in dB, nothing is played. */
const NOTHING = -58;
const names = (blows: readonly { name: string }[]) => [...new Set(blows.map(({ name }) => name))];

test.each(ROBOTS)('$name stands still and makes no sound', async ({ id }) => {
  const hall = await Hall.open({ blue: FREE }, { robotId: id });
  hall.play(1, { pose: 'carry' }).play(1.5).hush().play(1);
  for (const { left, right, servo, rolls, slips, onBumper } of hall.heard) {
    expect(motorDb(DRIVE_TRAIN, left, 1)).toBeNull();
    expect(motorDb(DRIVE_TRAIN, right, 1)).toBeNull();
    expect(servo).toBe(0);
    for (const db of [rollDb(rolls), slipDb(slips), bumperDb(rolls, onBumper)]) {
      expect(db).toBeLessThan(NOTHING);
    }
  }
  expect(hall.blows).toEqual([]);
  hall.leave();
});

test.each(ROBOTS)(
  'the hand of $name pushes against its rubber band, or not at all',
  async ({ id, gripper }) => {
    const hall = await Hall.open({ blue: FREE }, { robotId: id });
    const hasBand = gripper.closedByBand === true;
    hall.play(2, { pose: 'pickup-block' });
    expect(hall.heard.at(-1)!.holds).toBe(hasBand);
    // On its way it sings, and it does not hum.
    hall.hush().play(0.1, { grip: true });
    expect(hall.heard.at(-1)!.holds).toBe(false);
    // Closed around nothing it has arrived.
    hall.play(1, { grip: true });
    expect(hall.heard.at(-1)!.holds).toBe(false);
    hall.leave();
  },
);

test.each(ROBOTS)('$name drives: its wheels turn as fast as it goes', async (robot) => {
  const hall = await Hall.open({ blue: { x: -1, z: 1, heading: 0 } }, { robotId: robot.id });
  hall.play(1.2, { forward: 1 });
  const { left, right, rolls } = hall.heard.at(-1)!;
  const wheel = 2 * Math.PI * robot.wheels[0]!.radius;
  expect(rolls).toBeGreaterThan(1);
  expect(left).toBeCloseTo(rolls / wheel, 0);
  expect(right).toBeCloseTo(rolls / wheel, 0);
  expect(names(hall.blows)).toEqual([]);
  hall.hush().play(0.6).hush().play(0.8, { turn: 1 });
  const turning = hall.heard.at(-1)!;
  expect(turning.left).toBeLessThan(-1);
  expect(turning.right).toBeGreaterThan(1);
  hall.leave();
});

test.each([
  { obstacle: 'the wall', name: 'wall', poses: { blue: { x: 0.9, z: 1.2, heading: 0 } } },
  {
    obstacle: 'another robot',
    name: 'crash',
    poses: { blue: { x: -0.6, z: 1, heading: 0 }, red: { x: 0.5, z: 1, heading: 0 } },
  },
  {
    obstacle: 'a container',
    name: 'foam-box',
    poses: { blue: { x: CONTAINER_SPOTS[1]!.position[0], z: -0.35, heading: Math.PI / 2 } },
  },
])('a robot runs into $obstacle, and that is one loud blow', async ({ poses, name }) => {
  const hall = await Hall.open(poses);
  hall.play(1.6, { forward: 1 });
  const hits = hall.blows.filter((blow) => blow.name === name);
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.length).toBeLessThan(5);
  expect(Math.max(...hits.map(({ speed }) => speed))).toBeGreaterThan(0.4);
  hall.leave();
});

test('fast turns and hard brakes on the foam are no blows', async () => {
  const hall = await Hall.open({ blue: { x: -1.1, z: 1, heading: 0 } });
  hall.play(0.5, { pose: 'carry' });
  for (const forward of [1, 0, -1, 0]) hall.play(0.7, { forward });
  for (const turn of [1, -1, 0]) hall.play(0.7, { turn });
  expect(hall.blows).toEqual([]);
  hall.leave();
});

test('the bumper knocks under the wheels, a few times and not in every picture', async () => {
  const start = BUMPER.centerZ + BUMPER.width / 2 + 0.55;
  const hall = await Hall.open({ blue: { x: 0, z: start, heading: Math.PI / 2 } });
  hall.play(1, { pose: 'carry' }).hush().play(1.8, { forward: 0.8 });
  const bumps = hall.blows.filter(({ name }) => name === 'bump');
  expect(bumps.length).toBeGreaterThan(3);
  expect(bumps.length).toBeLessThan(25);
  expect(hall.most('onBumper')).toBeGreaterThan(0.4);
  hall.leave();
});

test.each(ROBOTS)(
  '$name is heard when its arm or lift moves, and when it grips',
  async ({ id }) => {
    const hall = await Hall.open({ blue: FREE }, { robotId: id });
    hall.play(2, { pose: 'pickup-block' }).hush().play(2, { pose: 'place-cone' });
    // Upwards is positive: there the motor has to lift the weight.
    expect(Math.max(...hall.heard.map(({ lever }) => lever))).toBeGreaterThan(0.1);
    hall.hush().play(2, { pose: 'pickup-block' });
    expect(Math.min(...hall.heard.map(({ lever }) => lever))).toBeLessThan(-0.1);
    hall.hush().play(0.8, { grip: true });
    expect(hall.most('servo') + hall.most('rollers')).toBeGreaterThan(0.1);
    hall.leave();
  },
);

test('a claw closes: around nothing it clacks once, around a block it is the foam', async () => {
  const empty = await Hall.open({ blue: FREE });
  empty.play(1.5, { pose: 'pickup-block' }).hush().play(1, { grip: true });
  expect(empty.blows.map(({ name }) => name)).toEqual(['clack']);
  const { landing } = empty.world.observe().robots[0]!;
  empty.leave();

  const full = await Hall.open(
    { blue: FREE },
    { pieces: [standing('block', landing[0], landing[2])] },
  );
  full.play(1.5, { pose: 'pickup-block' }).hush().play(1, { grip: true });
  expect(full.blows.map(({ name }) => name)).toEqual(['grab']);
  // What lies in the hand is not heard by itself. The servos that hold it are.
  full.hush().play(1.5, { grip: true, pose: 'carry' });
  expect(full.fromPieces).toEqual([]);
  expect(full.heard.at(-1)!.holds).toBe(true);
  full.play(0.6);
  expect(full.heard.at(-1)!.holds).toBe(false);
  full.leave();
});

test('a block falls: the higher, the harder, and it matters on what', async () => {
  const [{ position: box }] = CONTAINER_SPOTS as readonly [(typeof CONTAINER_SPOTS)[0]];
  const drop = async (x: number, z: number, height: number) => {
    const hall = await Hall.open(
      { blue: { x: 1, z: 1, heading: 0 } },
      { pieces: [standing('block', x, z, height)] },
    );
    hall.play(1.2);
    hall.leave();
    return hall.fromPieces;
  };
  const [low, high] = [await drop(-1, 1, 0.05), await drop(-1, 1, 0.4)];
  expect(low[0]!.name).toBe('foam-mat');
  expect(high[0]!.name).toBe('foam-mat');
  // From 5 cm it arrives with 1.0 m/s and from 40 cm with 2.8 m/s.
  expect(low[0]!.speed).toBeGreaterThan(0.6);
  expect(high[0]!.speed).toBeGreaterThan(1.8 * low[0]!.speed);
  expect(blowDb('foam-mat', high[0]!.speed)!).toBeGreaterThan(blowDb('foam-mat', low[0]!.speed)!);
  expect((await drop(box[0], box[2], 0.4))[0]!.name).toBe('foam-box');
});

test('pieces that stand around make no sound, from the first picture on', async () => {
  const pieces = [standing('block', -1, 1), standing('cone', -0.6, 1), standing('block', -1, 0.6)];
  const hall = await Hall.open({ blue: { x: 1, z: 1, heading: 0 } }, { pieces });
  expect(hall.play(1).fromPieces).toEqual([]);
  hall.leave();
});

test.each([30, 60, 120])('at %i pictures a second the same can be heard', async (fps) => {
  const hall = await Hall.open({ blue: { x: 0.4, z: 1.2, heading: 0 } }, { fps });
  hall.play(1.4, { forward: 1 });
  expect(hall.most('left')).toBeGreaterThan(2.5);
  expect(hall.most('left')).toBeLessThan(6);
  expect(names(hall.blows)).toContain('wall');
  expect(hall.blows.length).toBeLessThan(9);
  hall.leave();
});

test('after a rescue the robot is set down, and nothing races', async () => {
  const hall = await Hall.open({ blue: { x: FIELD_SIZE / 2 - 0.4, z: 0.4, heading: 0 } });
  hall.play(0.5).hush();
  hall.world.rescue('blue');
  hall.play(6);
  expect(hall.most('rolls')).toBeLessThan(0.6);
  expect(hall.most('left')).toBeLessThan(1);
  expect(hall.blows.length).toBeLessThan(4);
  hall.leave();
});

test('a crash is one blow, although both robots feel it', () => {
  const blow = (name: Blow['name'], speed: number): Blow => ({ name, speed, x: 0 });
  const [soft, hard, bump] = [blow('crash', 0.4), blow('crash', 0.7), blow('bump', 0.3)];
  expect(onceCrashed([soft, bump, hard])).toEqual([bump, hard]);
  expect(onceCrashed([soft, bump])).toEqual([soft, bump]);
});

test('motors work hard at a full start and easily at a steady speed, also those of a bot', async () => {
  const hall = await Hall.open({ blue: { x: -1.1, z: 1, heading: 0 } });
  const load = new LoadEar();
  hall.play(0.25, { forward: 1 });
  const start = hall.heard.map((noise) => load.hear({ ...noise, blows: [] }, 1 / 60));
  expect(Math.max(...start)).toBeGreaterThan(0.6);
  hall.play(0.7, { forward: 1 }).hush().play(0.3, { forward: 1 });
  const steady = hall.heard.map((noise) => load.hear({ ...noise, blows: [] }, 1 / 60));
  expect(steady.at(-1)).toBeLessThan(0.35);
  // With a measured current it says the same.
  const told = new LoadEar();
  const strained = hall.heard.map((noise) => told.hear({ ...noise, blows: [] }, 1 / 60, 10));
  expect(strained.at(-1)).toBeGreaterThan(0.6);
  hall.leave();
});
