import { expect, test } from 'vitest';
import { BOT_PACES, BOT_SKILLS } from '../../control/bot';
import { playAgainst } from '../testing/play-bot';

test('a better level drives at a faster robot speed, so a beginner meets a calm bot first', () => {
  expect(BOT_SKILLS.map((skill) => BOT_PACES[skill])).toEqual(['calm', 'normal', 'full']);
});

/**
 * One match says more about luck than about a level, so these count together. How far the levels are
 * apart in whole matches is measured, see measured.test.ts.
 */
const SEEDS = [1, 2];

test.each([
  ['tree-lifter', 'champion', 'regular'],
  ['class-bot-plus', 'regular', 'rookie'],
] as const)(
  '%s: a %s is ahead of a %s after a minute, with one penalty in two matches at most',
  { timeout: 240_000 },
  async (robotId, skill, other) => {
    let [ahead, penalties, rescues] = [0, 0, 0];
    for (const seed of SEEDS) {
      const foe = { robotId, skill: other };
      const report = await playAgainst({ robotId, skill, seed, foe, seconds: 60 });
      ahead += report.bot.total - report.foe!.total;
      penalties += report.log.length;
      rescues += report.rescues;
    }
    expect(ahead).toBeGreaterThan(0);
    expect(penalties).toBeLessThan(SEEDS.length);
    expect(rescues).toBe(0);
  },
);
