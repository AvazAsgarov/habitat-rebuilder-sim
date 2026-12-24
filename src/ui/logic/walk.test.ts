import { expect, test } from 'vitest';
import { walk } from './walk';

test('the list is round', () => {
  expect(walk(0, 1, 3)).toBe(1);
  expect(walk(2, 1, 3)).toBe(0);
  expect(walk(0, -1, 3)).toBe(2);
});
