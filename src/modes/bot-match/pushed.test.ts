/**
 * Matches against a robot that does nothing else than push or ram. The bot does not earn much then:
 * docs/status.md says how much, and how often it hits back or stands still for long in whole matches.
 * One robot plays three short ones here, so a change that brings this back more often shows at once.
 */
import { expect, test } from 'vitest';
import { playAgainst } from '../testing/play-bot';

const SEEDS = [1, 2, 3];

test.each(['pushes', 'rams'] as const)(
  'in three short matches the bot neither hits a robot that %s it nor stands still for long',
  { timeout: 240_000 },
  async (foe) => {
    for (const seed of SEEDS) {
      const match = {
        robotId: 'class-bot-plus',
        skill: 'regular',
        seed,
        foe,
        seconds: 45,
      } as const;
      const report = await playAgainst(match);
      const hits = report.log.filter(({ team, rule }) => team === 'red' && rule === 'P-HIT');
      expect(hits, `match ${seed}`).toEqual([]);
      expect(report.stood.seconds, `match ${seed}`).toBeLessThan(20);
    }
  },
);
