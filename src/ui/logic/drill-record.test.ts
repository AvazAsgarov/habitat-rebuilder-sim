import { expect, test } from 'vitest';
import { version } from '../../../package.json';
import type { BestRun } from '../../progress';
import { drillRecord } from './drill-record';

const run = (value: number, change: Partial<BestRun> = {}): BestRun => ({
  ...{ modeId: 'ramp-run', robotId: 'tree-lifter', pace: 'calm', level: 'easy', value },
  ...{ better: 'lower', stars: 1, mostStars: 1, date: '2027-01-02T10:00:00.000Z', version },
  ...change,
});
const record = (...runs: BestRun[]) => drillRecord(runs, 'ramp-run', 'tree-lifter')?.value;

test('the best run is the best of all speeds, whichever way the drill counts', () => {
  expect(record(run(11), run(9, { pace: 'full' }), run(12, { pace: 'normal' }))).toBe(9);
  const longer = { better: 'higher' } as const;
  expect(record(run(11, longer), run(9, { ...longer, pace: 'full' }))).toBe(11);
});

test('another robot, another drill or an older version does not count', () => {
  expect(record(run(11), run(5, { robotId: 'roller-tube' }), run(5, { modeId: 'x' }))).toBe(11);
  expect(record(run(11), run(5, { pace: 'full', version: '0.0.1' }))).toBe(11);
  expect(record()).toBeUndefined();
});

test('a run of an older version is better than nothing', () => {
  expect(record(run(5, { version: '0.0.1' }))).toBe(5);
});
