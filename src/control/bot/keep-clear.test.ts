import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { PhysicsWorld } from '../../sim/world';
import type { StartPose } from '../../spec/field';
import { wrapAngle } from '../../shared/math';
import { headingOn } from '../autopilot/driving';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import type { Action, Pace } from '../types';
import { Caution } from './caution';
import { Contact } from './contact';
import { openJobs } from './jobs';
import { gapToRival } from './rival';
import { wayToGoal, type Way } from './ways';

const ROBOT = getRobot('class-bot-plus');
const TO_CONTAINERS = Math.PI / 2;

/** A red driver who sees a blue robot somewhere on the field. */
async function driverAt(own: StartPose, other: StartPose): Promise<Player> {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: ROBOT.id, pose: own },
      { team: 'blue', robotId: ROBOT.id, pose: other },
    ],
  });
  const player = new Player(ROBOT, 'red', DEFAULTS);
  player.see(world.observe());
  world.dispose();
  return player;
}

const allowed = (player: Player, ...actions: Action[]): Action[] => [
  ...new Caution(player, new Contact(player)).check({
    held: new Set(actions),
    pressed: new Set(),
  }).held,
];

test('lets go of the keys that lead into another robot, and keeps the others', async () => {
  const other = { x: 1, z: 0.46, heading: TO_CONTAINERS };
  const close = await driverAt({ x: 1, z: 1, heading: TO_CONTAINERS }, other);
  expect(allowed(close, 'forward')).toEqual([]);
  expect(allowed(close, 'back')).toEqual(['back']);
  const farther = await driverAt({ x: 1, z: 1.3, heading: TO_CONTAINERS }, other);
  expect(allowed(farther, 'forward')).toEqual(['forward']);
});

test('robots that touch may only drive apart', async () => {
  const own = { x: 1, z: 1, heading: TO_CONTAINERS };
  const behind = await driverAt(own, { x: 1, z: 1.38, heading: TO_CONTAINERS });
  expect(allowed(behind, 'forward')).toEqual(['forward']);
  expect(allowed(behind, 'back')).toEqual([]);
  // Turning would shove the other robot with a corner.
  expect(allowed(behind, 'left')).toEqual([]);
  const beside = await driverAt(own, { x: 1.39, z: 1, heading: TO_CONTAINERS });
  expect(allowed(beside, 'forward', 'left')).toEqual(['forward']);
});

test('counts since when the other robot has been in the way', async () => {
  const own = { x: 1, z: 1, heading: TO_CONTAINERS };
  const player = await driverAt(own, { x: 1, z: 0.46, heading: TO_CONTAINERS });
  const caution = new Caution(player, new Contact(player));
  const press = (action: Action) => caution.check({ held: new Set([action]), pressed: new Set() });
  press('forward');
  expect(caution.blockedSince).toBe(player.time);
  press('back');
  expect(caution.blockedSince).toBeNull();
});

/**
 * How close a robot comes to one that stands still, when its driver holds one key all the time. From
 * these distances it is still speeding up when it has to let go.
 */
async function closest(robotId: string, pace: Pace, key: Action, other: StartPose) {
  const own = { x: 1, z: 1.3, heading: key === 'back' ? -TO_CONTAINERS : TO_CONTAINERS };
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId, pose: own },
      { team: 'blue', robotId: ROBOT.id, pose: other },
    ],
  });
  const player = new Player(getRobot(robotId), 'red', { ...DEFAULTS, pace });
  const contact = new Contact(player);
  const caution = new Caution(player, contact);
  let least = Infinity;
  for (let step = 0; step < 150; step++) {
    player.see(world.observe());
    contact.see();
    least = Math.min(least, gapToRival(player));
    world.step({ red: player.send(caution.check({ held: new Set([key]), pressed: new Set() })) });
  }
  world.dispose();
  return least;
}

test.each(
  ROBOTS.flatMap(({ id }) => (['calm', 'full'] as const).map((pace) => [id, pace] as const)),
)(
  '%s at %s pace stops in front of a robot that stands still, from any distance',
  async (robotId, pace) => {
    for (const key of ['forward', 'back'] as const) {
      for (const way of [0.6, 0.75, 0.9]) {
        const other = { x: 1, z: 1.3 - way, heading: TO_CONTAINERS };
        expect(await closest(robotId, pace, key, other), `${key}, ${way} m`).toBeGreaterThan(0);
      }
    }
    for (const aside of [0.47, 0.51]) {
      const other = { x: 1 - aside, z: 1, heading: TO_CONTAINERS };
      expect(await closest(robotId, pace, 'left', other), `${aside} m aside`).toBeGreaterThan(0);
    }
  },
);

test('does not take a way for blocked while the robot still rolls on', async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: ROBOT.id, pose: { x: 1, z: 1.3, heading: TO_CONTAINERS } },
      { team: 'blue', robotId: ROBOT.id, pose: { x: 1, z: 0.5, heading: TO_CONTAINERS } },
    ],
  });
  const player = new Player(ROBOT, 'red', { ...DEFAULTS, pace: 'full' });
  const caution = new Caution(player, new Contact(player));
  let letGoAt: number | null = null;
  while (caution.blockedSince === null) {
    player.see(world.observe());
    expect(player.time).toBeLessThan(3);
    const keys = caution.check({ held: new Set(['forward']), pressed: new Set() });
    if (keys.held.size === 0) letGoAt ??= player.time;
    world.step({ red: player.send(keys) });
  }
  world.dispose();
  expect(caution.blockedSince).toBeGreaterThan(letGoAt! + 0.2);
  expect(Math.hypot(...player.own.velocity)).toBeLessThan(0.15);
});

/** Thinks to the end. The time stands still meanwhile. */
function think(player: Player): { way: Way | null; steps: number } {
  const reach = player.shape.reach('place-1');
  const goals = openJobs(player, []).map(({ spot }, i) => ({ spot, reach, extra: i, work: 2 }));
  const thoughts = wayToGoal(player, goals);
  for (let steps = 0; ; steps++) {
    const { done, value } = thoughts.next();
    if (done) return { way: value, steps };
  }
}

test('brings a load to another container when a robot is parked at the first one', async () => {
  const lane = { x: 1.1, z: 0.9, heading: TO_CONTAINERS };
  const free = think(await driverAt(lane, { x: -1, z: 1, heading: 0 }));
  expect(free.way!.goal.extra).toBe(0);
  const [x] = free.way!.goal.spot;
  const parked = think(await driverAt(lane, { x, z: -1.2, heading: TO_CONTAINERS }));
  expect(Math.abs(parked.way!.goal.spot[0] - x)).toBeGreaterThan(0.35);
});

test('passes a robot that is parked on the bumper where there is just room beside it', async () => {
  const lane = { x: 1.43, z: 1.37, heading: TO_CONTAINERS };
  const { way } = think(await driverAt(lane, { x: 1.1, z: 0.2, heading: TO_CONTAINERS }));
  expect(way!.trouble).toBeLessThan(10);
  expect(way!.legs.some(({ to: [x] }) => x > 1.5)).toBe(true);
});

test.each([1, 3, 5, 7])('gets away from a parked robot %i cm in front of it', async (cm) => {
  const inFront = { x: 1.45, z: 0.2, heading: TO_CONTAINERS };
  const meets = { x: 1.45, z: 0.8, heading: TO_CONTAINERS };
  const gap = gapToRival(await driverAt(meets, inFront));
  const player = await driverAt({ ...meets, z: meets.z - gap + cm / 100 }, inFront);
  expect(gapToRival(player)).toBeCloseTo(cm / 100, 3);
  expect(think(player).way!.trouble).toBeLessThan(10);
});

test('plans no first move that it would not dare to make', async () => {
  const own = { x: 0.9, z: -0.7, heading: -Math.PI / 2 };
  const player = await driverAt(own, { x: 1.2, z: -1.1, heading: TO_CONTAINERS });
  expect(allowed(player, 'left')).toEqual([]);
  const [first] = think(player).way!.legs;
  const angle = wrapAngle(headingOn(player.stand, first!) - player.stand.heading);
  expect(angle).toBeLessThan(0.02);
});

test('finds no way when the other robot fills the lane, and does not think for ever', async () => {
  const own = { x: 1.55, z: 1.55, heading: TO_CONTAINERS };
  const { way, steps } = think(await driverAt(own, { x: 1.5, z: 1.05, heading: 0 }));
  expect(way).toBeNull();
  expect(steps).toBeLessThan(240);
});
