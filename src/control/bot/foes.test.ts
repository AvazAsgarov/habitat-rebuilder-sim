import { expect, test } from 'vitest';
import { playAgainst } from './testing';

const rulesBrokenBy = (team: 'red' | 'blue', log: readonly { rule: string; team: string }[]) =>
  log.filter((event) => event.team === team).map(({ rule }) => rule);

test.each([
  ['tree-lifter', 'on the bumper'],
  ['class-bot-plus', 'at the containers'],
  ['roller-tube', 'in circles'],
] as const)(
  '%s finds another way when a robot is %s',
  { timeout: 120_000 },
  async (robotId, foe) => {
    const report = await playAgainst({
      robotId,
      skill: 'champion',
      seed: 2,
      foe,
      seconds: 60,
    });
    expect(rulesBrokenBy('red', report.log)).toEqual([]);
    expect(report.bot.trees).toBeGreaterThan(0);
  },
);

const SEEDS = [1, 2, 3];

// Pieces that a rammer shoves over while the bot moves count against it, so one match may go wrong.
test.each([
  ['pushes', 3],
  ['rams', 2],
] as const)(
  'a robot that %s never gets the bot a penalty for a hit',
  { timeout: 240_000 },
  async (foe, goodMatches) => {
    const points: number[] = [];
    for (const seed of SEEDS) {
      const report = await playAgainst({
        robotId: 'class-bot-plus',
        skill: 'regular',
        seed,
        foe,
        seconds: 60,
      });
      expect(rulesBrokenBy('red', report.log)).not.toContain('P-HIT');
      points.push(report.bot.total);
    }
    const good = points.filter((total) => total > 0);
    expect(good.length, points.join()).toBeGreaterThanOrEqual(goodMatches);
  },
);

test('waits calmly when the nursery is empty', { timeout: 120_000 }, async () => {
  const report = await playAgainst({
    robotId: 'class-bot-plus',
    skill: 'champion',
    seed: 1,
    pieces: { block: 2, cone: 1 },
    seconds: 45,
  });
  expect(report.bot.total).toBe(140);
  expect(report.log).toEqual([]);
});
