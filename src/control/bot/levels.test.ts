import { expect, test } from 'vitest';
import { playAgainst } from './testing';

/** Whole matches with real physics take long, so each one checks a level, a robot and the rules. */
test.each([
  ['class-bot-plus', 'champion', 'rookie'],
  ['tree-lifter', 'champion', 'regular'],
  ['roller-tube', 'regular', 'rookie'],
] as const)(
  '%s: a %s beats a %s, and both keep the rules',
  { timeout: 240_000 },
  async (...args) => {
    const [robotId, skill, other] = args;
    const report = await playAgainst({ robotId, skill, seed: 1, foe: { robotId, skill: other } });
    expect(report.bot.total).toBeGreaterThan(report.foe.total);
    expect(report.foe.trees).toBeGreaterThan(0);
    expect(report.log).toEqual([]);
    expect(report.rescues).toBe(0);
  },
);
