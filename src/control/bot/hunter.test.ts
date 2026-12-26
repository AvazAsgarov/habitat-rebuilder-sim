import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { IDLE, type RobotCommand } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import type { StartPose } from '../../spec/field';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { Contact } from './contact';
import { Hunter } from './hunter';

const ROBOT = getRobot('class-bot-plus');
const COMES: RobotCommand = { ...IDLE, forward: 0.6 };
const LEAVES: RobotCommand = { ...IDLE, forward: -0.6 };

/** The bot stands in its lane. The other robot gets one order after the other, with its seconds. */
async function watch(blue: StartPose, ...orders: [RobotCommand, number][]): Promise<Hunter> {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: ROBOT.id, pose: { x: 1.2, z: 1, heading: Math.PI / 2 } },
      { team: 'blue', robotId: ROBOT.id, pose: blue },
    ],
  });
  const player = new Player(ROBOT, 'red', DEFAULTS);
  const contact = new Contact(player);
  const hunter = new Hunter(player, contact);
  for (const [order, seconds] of orders)
    for (let i = 0; i < seconds * world.rate; i++) {
      world.step({ blue: order });
      player.see(world.observe());
      contact.see();
      hunter.see();
    }
  world.dispose();
  return hunter;
}

const FACES_BOT = { x: -1, z: 1, heading: 0 };

test('a robot that drives straight at the bot is after it', async () => {
  expect((await watch(FACES_BOT, [COMES, 0.8])).isHunting).toBe(true);
  expect((await watch(FACES_BOT, [IDLE, 0.8])).isHunting).toBe(false);
});

test('a robot that drives past is not', async () => {
  const passes = { x: -0.4, z: 1.4, heading: Math.PI / 2 };
  expect((await watch(passes, [COMES, 1.2])).isHunting).toBe(false);
});

test('the chase is over when the other robot has stopped, and when it drives away', async () => {
  const stopped = await watch(FACES_BOT, [COMES, 0.8], [IDLE, 2]);
  expect(stopped.isHunting).toBe(false);
  expect(stopped.isStill).toBe(true);
  // After a push it is expected to come again, but not while it leaves.
  const pushed = await watch(FACES_BOT, [COMES, 3]);
  expect(pushed.isHunting).toBe(true);
  expect((await watch(FACES_BOT, [COMES, 3], [LEAVES, 1])).isHunting).toBe(false);
});

test('for a while after a chase it expects more loose pieces', async () => {
  const calm = await watch(FACES_BOT, [IDLE, 1]);
  const hunted = await watch(FACES_BOT, [COMES, 0.8], [IDLE, 3]);
  expect(hunted.nextComes).toBeGreaterThan(calm.nextComes);
});
