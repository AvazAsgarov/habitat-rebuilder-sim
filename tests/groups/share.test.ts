import { describe, expect, test } from 'vitest';
import { groupOf, slowestFirst, type Times } from './share.ts';

const names = Array.from({ length: 37 }, (_, i) => `test ${i}`);
const itself = (name: string): string => name;
const TIMES: Record<string, Times> = {
  'no seconds at all': { usual: 0, slow: {} },
  'only usual ones': { usual: 3, slow: {} },
  'a few slow ones': { usual: 2, slow: { 'test 5': 50, 'test 6': 20, 'test 30': 90 } },
  'one that is gone': { usual: 2, slow: { 'another name': 500 } },
};

describe.each(Object.entries(TIMES))('%s', (_, times) => {
  test.each([1, 2, 3, 8, 50])('every test is in exactly one of %i groups', (total) => {
    const groups = Array.from({ length: total }, (_, i) =>
      groupOf(names, itself, times, { current: i + 1, total }),
    );
    expect(groups.flat().sort()).toEqual([...names].sort());
  });

  test('every machine makes the same groups, in whatever order it finds the tests', () => {
    const shard = { current: 2, total: 3 };
    expect(groupOf([...names].reverse(), itself, times, shard)).toEqual(
      groupOf(names, itself, times, shard),
    );
  });
});

test('the groups take about the same time', () => {
  const times = TIMES['a few slow ones']!;
  const seconds = [1, 2, 3].map((current) =>
    groupOf(names, itself, times, { current, total: 3 }).reduce(
      (sum, name) => sum + (times.slow[name] ?? times.usual),
      0,
    ),
  );
  // 228 seconds in all, and the slowest test alone takes 90.
  expect(seconds).toEqual([90, 70, 68]);
});

test('the slowest one starts first', () => {
  expect(slowestFirst(names, itself, TIMES['a few slow ones']!).slice(0, 3)).toEqual([
    'test 30',
    'test 5',
    'test 6',
  ]);
});
