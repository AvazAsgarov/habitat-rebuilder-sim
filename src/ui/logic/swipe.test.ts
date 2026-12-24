import { expect, test } from 'vitest';
import { swipeStep, walk, wayTo } from './swipe';

test('a long drag or a quick flick turns the page, a slip does not', () => {
  expect(swipeStep(-80, 600)).toBe(1);
  expect(swipeStep(80, 600)).toBe(-1);
  expect(swipeStep(-20, 30)).toBe(1);
  expect(swipeStep(-20, 400)).toBe(0);
  expect(swipeStep(3, 1)).toBe(0);
  expect(swipeStep(0, 0)).toBe(0);
});

test('the list is round', () => {
  expect(walk(2, 1, 3)).toBe(0);
  expect(walk(0, -1, 3)).toBe(2);
});

test('the shorter way round tells the direction', () => {
  expect(wayTo(0, 1, 3)).toBe(1);
  expect(wayTo(2, 0, 3)).toBe(1);
  expect(wayTo(0, 2, 3)).toBe(-1);
  expect(wayTo(1, 0, 3)).toBe(-1);
});
