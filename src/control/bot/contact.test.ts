import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { IDLE, type RobotCommand } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { Contact } from './contact';

const ROBOT = getRobot('class-bot-plus');
const FORWARD: RobotCommand = { ...IDLE, forward: 0.6 };

/** Two robots face each other in the nursery, and one of them drives for a second. */
async function meet(red: RobotCommand, blue: RobotCommand): Promise<Contact> {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: ROBOT.id, pose: { x: 0.45, z: 1, heading: Math.PI } },
      { team: 'blue', robotId: ROBOT.id, pose: { x: -0.45, z: 1, heading: 0 } },
    ],
  });
  const player = new Player(ROBOT, 'red', DEFAULTS);
  const contact = new Contact(player);
  for (let i = 0; i < 1.2 * world.rate; i++) {
    world.step({ red, blue });
    player.see(world.observe());
    contact.see();
  }
  world.dispose();
  return contact;
}

test('a robot that was run into may push itself free', async () => {
  const contact = await meet(IDLE, FORWARD);
  expect(contact.mayPush).toBe(true);
  expect(contact.isPushed).toBe(false);
});

test('a robot that ran into the other one may not push', async () => {
  expect((await meet(FORWARD, IDLE)).mayPush).toBe(false);
});

test('without a touch there is nothing to push', async () => {
  expect((await meet(IDLE, IDLE)).mayPush).toBe(false);
});
