import { expect, test } from 'vitest';
import { adviceOf, READINGS, readingOf } from './readings';
import { RULES, type PenaltyId, type RuleId } from './rules';

const idOf = (...offence: Parameters<typeof readingOf>) => readingOf(...offence)?.id;

test('a penalty rests on our reading only where the official text leaves it open', () => {
  expect(idOf({ rule: 'P-HELD' })).toBe('held');
  expect(idOf({ rule: 'P-HIT', byPush: true })).toBe('push');
  expect(idOf({ rule: 'P-CROSS', onBumper: true })).toBe('bumper');
  expect(idOf({ rule: 'P-CROSS', inLane: true })).toBeUndefined();
  const clear = (Object.keys(RULES) as RuleId[]).filter((rule) => !readingOf({ rule }));
  const penalties = clear.filter((rule): rule is PenaltyId => rule.startsWith('P-'));
  expect(penalties.sort()).toEqual(
    ['P-CARRY', 'P-CROSS', 'P-FIELD', 'P-HIT', 'P-LOOSE', 'P-TOUCH', 'P-TREE', 'P-WALL'].sort(),
  );
});

test('whoever has just paid for it reads what to do instead', () => {
  for (const reading of READINGS) expect(adviceOf(reading) !== '').toBe(!!reading.offence);
});

test('a line can be read at a glance', () => {
  for (const { question, more } of READINGS) {
    expect(question.length, question).toBeLessThan(60);
    expect(more.length, more).toBeLessThan(60);
  }
});
