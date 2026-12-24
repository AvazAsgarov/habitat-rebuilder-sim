import { expect, test } from 'vitest';
import { createRandom } from '../shared/random';
import { fromText, toText } from './packing';

test('rows of any whole numbers come back', () => {
  const random = createRandom(1);
  for (const size of [0, 1, 2, 100, 40_000]) {
    for (const count of [1, 2, 50]) {
      const rows = Array.from({ length: count }, () =>
        Array.from({ length: 5 }, () => Math.round((2 * random() - 1) * size)),
      );
      expect(fromText(toText(rows), count, 5)).toEqual(rows.map((row) => row.map((n) => n + 0)));
    }
  }
});

test('what does not change takes almost no space', () => {
  const still = Array.from({ length: 1200 }, () => [12_345, 0, -7]);
  expect(toText(still).length).toBeLessThan(500);
});

test('another number of rows or columns is not accepted', () => {
  const rows = Array.from({ length: 40 }, (_, i) => [i, i * i, 0]);
  const text = toText(rows);
  expect(fromText(text, 40, 3)).toEqual(rows);
  for (const [count, columns] of [
    [39, 3],
    [41, 3],
    [40, 2],
    [40, 4],
    [60, 2],
  ] as const) {
    expect(fromText(text, count, columns)).toBeNull();
  }
});
