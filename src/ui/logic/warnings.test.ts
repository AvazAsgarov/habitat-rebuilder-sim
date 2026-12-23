import { expect, test } from 'vitest';
import { carriedState, isFinalStretch, looseState } from './warnings';

test('a counter warns at the limit, before the rule is broken', () => {
  expect([0, 1, 2, 3, 4].map(carriedState)).toEqual(['calm', 'calm', 'calm', 'full', 'over']);
  expect([0, 2, 3, 4, 9].map(looseState)).toEqual(['calm', 'calm', 'full', 'over', 'over']);
});

test('the last 30 seconds begin when the clock shows 0:30', () => {
  expect(isFinalStretch(30.01)).toBe(false);
  expect(isFinalStretch(30)).toBe(true);
  expect(isFinalStretch(0)).toBe(true);
  expect(isFinalStretch(null)).toBe(false);
});
