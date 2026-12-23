import { expect, test } from 'vitest';
import { scaleFor } from './scale';

test.each([
  [[240, 190], { from: 0, to: 250, step: 50 }],
  [[0], { from: 0, to: 50, step: 50 }],
  [[1120, 420], { from: 0, to: 1200, step: 200 }],
  [[-210, 190], { from: -300, to: 200, step: 100 }],
  [[-900], { from: -1000, to: 0, step: 200 }],
])('the scale for %j is round and contains zero', (points, expected) => {
  expect(scaleFor(points)).toEqual(expected);
});
