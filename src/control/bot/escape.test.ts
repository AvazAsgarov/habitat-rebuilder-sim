/** What the bot does with a robot that is somewhere it must not stay. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { CROSS_WAY_BACK } from '../../rules/limits';
import { createRandom } from '../../shared/random';
import { fillNursery } from '../../sim';
import { RESCUE_SECONDS } from '../../sim/rescue';
import { PhysicsWorld } from '../../sim/world';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { isAcross } from './border';
import { createBot } from './index';

const headings = [0, Math.PI / 2, Math.PI];

test.each(ROBOTS)(
  '$name drives home when it was pushed over the line',
  async ({ id }) => {
    for (const heading of headings) {
      const world = await PhysicsWorld.create({
        pieces: [],
        robots: [{ team: 'red', robotId: id, pose: { x: -0.05, z: -0.75, heading } }],
      });
      const bot = createBot({ team: 'red', robotId: id, skill: 'champion', seed: 1 });
      const player = new Player(getRobot(id), 'red', DEFAULTS);
      player.see(world.observe());
      expect(isAcross(player)).toBe(true);
      for (let i = 0; i < CROSS_WAY_BACK * world.rate; i++) {
        world.step({ red: bot.update(world.observe(), 1 / world.rate).command });
      }
      player.see(world.observe());
      expect(isAcross(player), `looking to ${heading}`).toBe(false);
      world.dispose();
    }
  },
  60_000,
);

test('asks for help when a parked robot keeps it over the line', async () => {
  const id = 'class-bot-plus';
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: id, pose: { x: -0.03, z: -1.36, heading: -Math.PI / 2 } },
      { team: 'blue', robotId: id, pose: { x: -0.05, z: -0.86, heading: Math.PI / 2 } },
    ],
  });
  const bot = createBot({ team: 'red', robotId: id, skill: 'champion', seed: 1 });
  const player = new Player(getRobot(id), 'red', DEFAULTS);
  let rescues = 0;
  for (let i = 0; i < (RESCUE_SECONDS + 10) * world.rate; i++) {
    const { command, rescue } = bot.update(world.observe(), 1 / world.rate);
    if (rescue) {
      rescues++;
      world.rescue('red');
    }
    world.step({ red: command });
  }
  player.see(world.observe());
  expect(rescues).toBe(1);
  expect(isAcross(player)).toBe(false);
  world.dispose();
}, 60_000);

test('plays on after one call for help when a robot that never moves again shuts it in', async () => {
  const id = 'tree-lifter';
  const world = await PhysicsWorld.create({
    pieces: fillNursery(createRandom(1)),
    robots: [
      { team: 'red', robotId: id, pose: { x: 1.55, z: 1.6, heading: Math.PI / 2 } },
      { team: 'blue', robotId: id, pose: { x: 1.38, z: 1.17, heading: 0.58 * Math.PI } },
    ],
  });
  const bot = createBot({ team: 'red', robotId: id, skill: 'champion', seed: 1 });
  const referee = new Referee({ treeValue: 140 });
  let rescues = 0;
  while (world.observe().time < 40) {
    const { command, rescue } = bot.update(world.observe(), 1 / world.rate);
    if (rescue) {
      rescues++;
      world.rescue('red');
    }
    world.step({ red: command });
  }
  expect(rescues).toBe(1);
  expect(referee.score(world.observe(), 'red').trees).toBeGreaterThan(0);
  world.dispose();
}, 60_000);
