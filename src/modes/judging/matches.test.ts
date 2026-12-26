import { describe, expect, test } from 'vitest';
import { RULES, type PenaltyId } from '../../spec/rules';
import { playJudged } from '../testing/play-judged';
import { MATCHES } from './index';
import { MEASURED_LOGS } from './measured';

const REMINDER = 'Run `npm run measure:judged`';
const sure = MEASURED_LOGS.map((log) => log.filter(({ isOpen }) => !isOpen));

test('every penalty comes up in the matches', () => {
  expect(MEASURED_LOGS, REMINDER).toHaveLength(MATCHES.length);
  const seen = new Set(sure.flat().map(({ rule }) => rule));
  const all = Object.keys(RULES).filter((rule) => RULES[rule as PenaltyId].points < 0);
  expect([...seen].sort()).toEqual(all.sort());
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

  test.each([1, 6])('match %i', { timeout: 120_000 }, async (number) => {
    const log = await playJudged(number, SECONDS);
    const measured = MEASURED_LOGS[number - 1]!.filter(({ time }) => time < SECONDS);
    expect(log.length).toBeGreaterThan(0);
    expect(log, REMINDER).toEqual(measured);
  });
});
