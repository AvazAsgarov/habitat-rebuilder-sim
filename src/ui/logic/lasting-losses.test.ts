import { expect, test } from 'vitest';
import type { Moment } from '../../modes/types';
import { createLossWatch } from './lasting-losses';

const moment = (kind: Moment['kind'], points: number, time: number): Moment => ({
  ...{ kind, points, time, since: time, rule: 'S-TREE', team: 'blue', at: null, pieces: [] },
});

test('a loss becomes news after a second, and only once', () => {
  const watch = createLossWatch();
  const loss = moment('loss', -140, 60);
  watch.add(loss);
  expect(watch.take(60.9, false)).toEqual([]);
  expect(watch.take(61, false)).toEqual([loss]);
  expect(watch.take(62, false)).toEqual([]);
});

test('a tree that only trembled is no news', () => {
  const watch = createLossWatch();
  watch.add(moment('loss', -140, 60));
  watch.add(moment('gain', 140, 60.3));
  expect(watch.take(70, false)).toEqual([]);
});

test('another gain does not hide the loss, and a gain alone does nothing', () => {
  const watch = createLossWatch();
  watch.add(moment('gain', 140, 59));
  watch.add(moment('loss', -140, 60));
  watch.add(moment('gain', 100, 60.5));
  expect(watch.take(61, false)).toHaveLength(1);
});

test('a piece that was put right does not hide another one', () => {
  const touching = (kind: Moment['kind'], pieces: number[], time: number): Moment => ({
    ...moment(kind, kind === 'loss' ? -20 : 20, time),
    ...{ rule: 'P-WALL', pieces },
  });
  const watch = createLossWatch();
  const loss = touching('loss', [4], 60);
  watch.add(loss);
  watch.add(touching('gain', [7], 60.3));
  expect(watch.take(61, false)).toEqual([loss]);
});

test('after the end nothing waits any longer, and a new match starts empty', () => {
  const watch = createLossWatch();
  watch.add(moment('loss', -140, 180));
  watch.clear();
  expect(watch.take(180, true)).toEqual([]);
  watch.add(moment('loss', -140, 180));
  expect(watch.take(180, true)).toHaveLength(1);
});
