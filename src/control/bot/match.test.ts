import { expect, test } from 'vitest';
import { Referee } from '../../rules';
import { createRandom } from '../../shared/random';
import { fillNursery } from '../../sim';
import type { RobotCommand, WorldState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { createBot, type Bot } from './index';
import { playAgainst, type MatchOptions } from './testing';

async function commandsOf(options: MatchOptions): Promise<RobotCommand[]> {
  const commands: RobotCommand[] = [];
  await playAgainst({ ...options, watch: (_, { command }) => commands.push(command) });
  return commands;
}

test('the same seed gives the same moves, another seed gives others', async () => {
  const options = {
    robotId: 'tree-lifter',
    skill: 'regular',
    foe: { robotId: 'class-bot-plus', skill: 'rookie' },
    seconds: 12,
  } as const;
  const first = await commandsOf({ ...options, seed: 3 });
  expect(await commandsOf({ ...options, seed: 3 })).toEqual(first);
  expect(await commandsOf({ ...options, seed: 4 })).not.toEqual(first);
}, 120_000);

test('a new bot takes over in the middle of a match, with pieces in the hand', async () => {
  const options = { team: 'red', robotId: 'tree-lifter', skill: 'champion' } as const;
  const world = await PhysicsWorld.create({
    pieces: fillNursery(createRandom(1)),
    robots: [{ team: 'red', robotId: options.robotId, pose: START_POSES.red }],
  });
  const referee = new Referee({ treeValue: 140 });
  const drive = (bot: Bot, isOver: (state: WorldState) => boolean): void => {
    while (!isOver(world.observe())) {
      world.step({ red: bot.update(world.observe(), 1 / world.rate).command });
    }
  };
  const held = (state: WorldState): number => referee.heldPieces(state, 'red').size;
  drive(createBot({ ...options, seed: 1 }), (state) => held(state) === 2 || state.time > 20);
  expect(held(world.observe())).toBe(2);
  // This is what playing on from a saved moment needs: nothing but the world.
  drive(createBot({ ...options, seed: 2 }), ({ time }) => time > 24);
  expect(referee.score(world.observe(), 'red').total).toBe(140);
  world.dispose();
}, 120_000);
