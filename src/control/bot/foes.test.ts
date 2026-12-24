import { expect, test } from 'vitest';
import { playAgainst } from './testing';

const rulesBrokenBy = (team: 'red' | 'blue', log: readonly { rule: string; team: string }[]) =>
  log.filter((event) => event.team === team).map(({ rule }) => rule);

test.each(['on the bumper', 'at the containers', 'in circles'] as const)(
  'finds another way when a robot is %s',
  { timeout: 120_000 },
  async (foe) => {
    const report = await playAgainst({
      robotId: 'tree-lifter',
      skill: 'champion',
      seed: 2,
      foe,
      seconds: 60,
    });
    expect(rulesBrokenBy('red', report.log)).toEqual([]);
    expect(report.bot.trees).toBeGreaterThan(0);
  },
);

test.each(['pushes', 'rams'] as const)(
  'a robot that %s never gets the bot a penalty for a hit',
  { timeout: 120_000 },
  async (foe) => {
    const report = await playAgainst({
      robotId: 'class-bot-plus',
      skill: 'regular',
      seed: 2,
      foe,
      seconds: 60,
    });
    expect(rulesBrokenBy('red', report.log)).not.toContain('P-HIT');
    expect(report.bot.total).toBeGreaterThan(0);
  },
);

test('waits calmly when the nursery is empty', { timeout: 120_000 }, async () => {
  const report = await playAgainst({
    robotId: 'class-bot-plus',
    skill: 'champion',
    seed: 1,
    pieces: ({ kind }, id) => (kind === 'block' ? id < 2 : id === 30),
    seconds: 45,
  });
  expect(report.bot.total).toBe(140);
  expect(report.log).toEqual([]);
});
