/** A bot asks for a repair when it can no longer build without one, as a person would. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { createRandom } from '../../shared/random';
import { fillNursery } from '../../sim';
import type { Breakable, WorldState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { createBot } from './index';
import { SKILL_LEVELS } from './skills';

async function start(robotId: string) {
  const world = await PhysicsWorld.create({
    pieces: fillNursery(createRandom(1)),
    robots: [{ team: 'red', robotId, pose: START_POSES.red }],
    breakdowns: true,
  });
  const bot = createBot({ team: 'red', robotId, skill: 'champion', seed: 1 });
  let rescues = 0;
  /** Plays for some seconds, or until something is so. The bot may think that it is later. */
  const play = (
    seconds: number,
    isDone: (state: WorldState) => boolean = () => false,
    late = 0,
  ) => {
    for (let i = 0; i < seconds * world.rate; i++) {
      const state = world.observe();
      if (isDone(state)) return;
      const { command, rescue } = bot.update({ ...state, time: state.time + late }, 1 / world.rate);
      if (rescue) {
        world.rescue('red');
        rescues += 1;
      }
      world.step({ red: command });
    }
  };
  const breakParts = (...broken: Breakable[]): void => {
    const hits = world['robots'][0]!['hits']!;
    hits.load({ ...hits.save(), broken, worn: broken });
  };
  const referee = new Referee({ treeValue: 140 });
  const trees = () => referee.score(world.observe(), 'red').trees;
  const playForTree = () => play(45, ({ tick }) => tick % 60 === 0 && trees() > 0);
  return { world, play, playForTree, breakParts, trees, rescues: () => rescues };
}

const cases = ROBOTS.map(({ id, name }, i) => ({
  id,
  name,
  chain: (['right-front-chain', 'left-front-chain', 'right-rear-chain'] as const)[i % 3]!,
  parts: (
    [
      ['left-front-chain', 'left-rear-chain'],
      ['right-front-chain', 'right-rear-chain'],
      ['hand'],
    ] as const
  )[i % 3]!,
}));

test.each(cases)(
  '$name is repaired and builds a tree after losing $parts',
  async (options) => {
    const { world, play, playForTree, breakParts, trees, rescues } = await start(options.id);
    play(4);
    expect(rescues()).toBe(0);
    breakParts(...options.parts);
    play(SKILL_LEVELS.champion.notices + 0.5);
    expect(rescues()).toBe(1);
    play(5.1);
    expect(world.observe().robots[0]!.damage).toMatchObject({ broken: [], worn: options.parts });
    playForTree();
    expect(trees()).toBeGreaterThan(0);
    expect(rescues()).toBe(1);
    world.dispose();
  },
  120_000,
);

test.each(cases)(
  '$name builds on without a repair when only its $chain is off',
  async ({ id, chain }) => {
    const { world, play, playForTree, breakParts, trees, rescues } = await start(id);
    play(4);
    breakParts(chain);
    playForTree();
    expect(trees()).toBeGreaterThan(0);
    expect(rescues()).toBe(0);
    expect(world.observe().robots[0]!.damage).toMatchObject({ broken: [chain] });
    world.dispose();
  },
  120_000,
);

test('near the end a repair costs more than it brings', async () => {
  const { world, play, breakParts, rescues } = await start(ROBOTS[0]!.id);
  const late = MATCH_SECONDS - 15;
  play(2, undefined, late);
  breakParts('hand');
  play(6, undefined, late);
  expect(rescues()).toBe(0);
  world.dispose();
}, 120_000);
