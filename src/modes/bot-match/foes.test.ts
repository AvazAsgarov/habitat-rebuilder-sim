/** Robots that are in the way, and what the bot does then. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { START_POSES } from '../../spec/field';
import { playAgainst } from '../testing/play-bot';

const mistakesIn = (log: readonly { rule: string; team: string }[]) =>
  log.filter(({ team }) => team === 'red').map(({ rule }) => rule);

test.each([
  ['tree-lifter', 'on the bumper'],
  ['class-bot-plus', 'at the containers'],
  ['roller-tube', 'in circles'],
] as const)(
  '%s finds another way when a robot is %s',
  { timeout: 120_000 },
  async (robotId, foe) => {
    const { log, bot } = await playAgainst({
      robotId,
      skill: 'champion',
      seed: 2,
      foe,
      seconds: 60,
    });
    expect(mistakesIn(log)).toEqual([]);
    expect(bot.trees).toBeGreaterThan(0);
  },
);

test.each(ROBOTS)(
  '$name plays on around a robot that lies on its back',
  { timeout: 120_000 },
  async ({ id }) => {
    const { log, bot, stood } = await playAgainst({
      robotId: id,
      skill: 'champion',
      seed: 2,
      foe: 'on its back',
      seconds: 40,
    });
    expect(mistakesIn(log)).toEqual([]);
    expect(bot.items.some(({ points }) => points > 0)).toBe(true);
    expect(stood.seconds).toBeLessThan(10);
  },
);

test('drives back to its start when nothing is left to do', { timeout: 120_000 }, async () => {
  let place = [0, 0, 0] as readonly number[];
  const { bot, log } = await playAgainst({
    robotId: 'class-bot-plus',
    skill: 'champion',
    seed: 1,
    pieces: { block: 2, cone: 1 },
    seconds: 60,
    watch: ({ robots }) => (place = robots[0]!.position),
  });
  expect(bot.total).toBe(140);
  expect(log).toEqual([]);
  const { x, z } = START_POSES.red;
  expect(Math.hypot(place[0]! - x, place[2]! - z)).toBeLessThan(0.3);
});
