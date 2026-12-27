import { describe, expect, test } from 'vitest';
import { RULES, type PenaltyId } from '../../spec/rules';
import { playJudged } from '../testing/play-judged';
import type { Violation } from './calls';
import { fingerprintOf } from './fingerprint';
import { isDecided, MATCHES, sceneOf } from './index';
import { FINGERPRINTS, SEEDS } from './matches';
import { MEASURED_LOGS } from './measured';

const REMINDER = 'Run `npm run measure:judged -- --seeds 1-8`';
const sure = MEASURED_LOGS.map((log) => log.filter(({ isOpen }) => !isOpen));

test('every penalty comes up in the matches', () => {
  expect(MEASURED_LOGS, REMINDER).toHaveLength(MATCHES.length);
  expect(SEEDS, REMINDER).toHaveLength(MATCHES.length);
  const seen = new Set(
    MEASURED_LOGS.flat()
      .filter(isDecided)
      .map(({ rule }) => rule),
  );
  const all = Object.keys(RULES).filter((rule) => RULES[rule as PenaltyId].points < 0);
  expect([...seen].sort()).toEqual(all.sort());
});

test('each match has the name of what there is to call in it', () => {
  expect(FINGERPRINTS, REMINDER).toEqual(MEASURED_LOGS.map(fingerprintOf));
  expect(new Set(FINGERPRINTS).size).toBe(MATCHES.length);
});

test('a piece is held at the end of one match only, by the bot that was told to', () => {
  const held = MEASURED_LOGS.flatMap((log, i) =>
    log
      .filter((one) => one.rule === 'P-HELD' && isDecided(one))
      .map(({ team }) => MATCHES[i]![team]),
  );
  expect(held, REMINDER).toHaveLength(1);
  expect(held[0]!.careless).toContain('P-HELD');
});

test.each(sure.map((log, i) => ({ number: i + 1, log })))(
  'match $number is worth judging',
  ({ log }) => {
    expect(log.length).toBeGreaterThanOrEqual(10);
    expect(new Set(log.map(({ rule }) => rule)).size).toBeGreaterThanOrEqual(3);
    // Something for both hands: not only one robot breaks the rules.
    for (const team of ['blue', 'red']) {
      expect(log.filter((one) => one.team === team).length).toBeGreaterThanOrEqual(3);
    }
  },
);

describe('the list was measured with these bots and this physics', () => {
  /** Long enough for the first mistakes of both. */
  const SECONDS = 32;

  const isEarly = ({ time }: Violation): boolean => time < SECONDS;

  test.each([1, 6])('match %i', { timeout: 120_000 }, async (number) => {
    const { log, clips } = await playJudged(number, SECONDS);
    expect(log.filter(isEarly).length).toBeGreaterThan(0);
    expect(log.filter(isEarly), REMINDER).toEqual(MEASURED_LOGS[number - 1]!.filter(isEarly));
    // Whoever has missed one, or was right, sees how it was.
    for (const one of log) if (isDecided(one)) expect(sceneOf(one, clips), one.rule).not.toBeNull();
  });
});
