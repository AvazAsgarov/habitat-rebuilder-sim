import { expect, test } from 'vitest';
import { RULES, type RuleId } from '../../spec/rules';
import { makeBill } from './bill';
import { side, trees } from './testing';
import { helpAndSpeed, jobWords, lossesOf } from './two-people';

const billOf = (...args: Parameters<typeof side>) => {
  const { score, log } = side(...args);
  return makeBill(score, log);
};

test('the result of two friends names their speeds if they differ, and their help always', () => {
  const [easy, hard] = [{ level: 'easy', pace: 'calm' } as const, { level: 'hard' } as const];
  expect(helpAndSpeed(easy, { ...hard, pace: 'calm' })).toEqual(['Easy', 'Hard']);
  expect(helpAndSpeed(easy, hard)).toEqual(['Easy, calm speed', 'Hard, full speed']);
  expect(helpAndSpeed({ ...easy, pace: 'full' }, hard)).toEqual(['Easy', 'Hard']);
});

test('the costliest loss comes first, whenever it happened', () => {
  const bill = billOf('blue', { 'P-WALL': 1, 'P-CROSS': 1, 'P-HIT': 2 });
  expect(lossesOf(bill).map(({ rule }) => rule.id)).toEqual(['P-HIT', 'P-CROSS', 'P-WALL']);
});

test('driver and operator each hear of what their own hands did', () => {
  const [driver, operator] = jobWords(billOf('blue', { 'P-CROSS': 2, 'P-WALL': 1 }));
  expect(driver).toMatchObject({ job: 'driver', points: -100 });
  expect(operator).toMatchObject({ job: 'operator', points: -20 });
});

test('good work gets a good word', () => {
  const words = jobWords(billOf('blue', trees(1)));
  expect(words.map(({ text, points }) => [text, points])).toEqual([
    ['Clean driving', 0],
    ['Clean building', 0],
  ]);
});

test('every penalty belongs to one of the two', () => {
  const penalties = (Object.keys(RULES) as RuleId[]).filter((id) => id.startsWith('P-'));
  for (const rule of penalties) {
    const blamed = jobWords(billOf('blue', { [rule]: 1 })).filter(({ points }) => points < 0);
    expect(blamed, rule).toHaveLength(1);
  }
});
