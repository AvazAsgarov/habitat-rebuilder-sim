import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { createRandom } from '../../shared/random';
import { fillNursery } from '../../sim';
import type { RobotCommand, WorldState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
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

const LAST_MOMENTS = ROBOTS.flatMap(({ id }) => [2, 5].map((left) => ({ id, left })));

test.each(LAST_MOMENTS)(
  '$id with a piece in its hand lets it go in the nursery when $left s are left',
  async ({ id, left }) => {
    const world = await PhysicsWorld.create({
      pieces: fillNursery(createRandom(1)),
      robots: [{ team: 'red', robotId: id, pose: START_POSES.red }],
    });
    const referee = new Referee({ treeValue: 140 });
    const held = (): number => referee.heldPieces(world.observe(), 'red').size;
    const bot = createBot({ team: 'red', robotId: id, skill: 'champion', seed: 1 });
    /** The clock that the bot sees may be ahead of the clock of the world. */
    const drive = (ahead: number, isOver: () => boolean): void => {
      while (!isOver()) {
        const state = world.observe();
        const seen = { ...state, time: state.time + ahead };
        world.step({ red: bot.update(seen, 1 / world.rate).command });
      }
    };
    drive(0, () => held() > 0 || world.observe().time > 30);
    expect(held()).toBeGreaterThan(0);
    const end = world.observe().time + left;
    drive(MATCH_SECONDS - end, () => world.observe().time >= end);
    expect(held()).toBe(0);
    expect(referee.loosePieces(world.observe(), 'red')).toHaveLength(0);
    world.dispose();
  },
  60_000,
);
