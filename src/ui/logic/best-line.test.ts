import { expect, test } from 'vitest';
import { MODES } from '../../modes';
import { DEFAULT_SETTINGS, type BestRun } from '../../progress';
import type { SavedResult } from '../../progress/types';
import { EDITION } from '../../replay';
import { bestLine } from './best-line';

const settings = { ...DEFAULT_SETTINGS, robotId: 'class-bot-plus' };
const result = (modeId: string, total: number, change: Partial<SavedResult> = {}): SavedResult => ({
  ...{ date: '2027-01-02T10:00:00.000Z', modeId, robotId: 'class-bot-plus', level: 'easy' },
  ...{ pace: 'calm', treeValue: settings.treeValue, seconds: 180, total, earned: total },
  ...{ penalties: 0, trees: 0 },
  ...change,
});
const run: BestRun = {
  ...{ modeId: 'ramp-run', robotId: 'class-bot-plus', pace: 'full', level: 'hard', value: 9.7 },
  ...{ better: 'lower', stars: 3, mostStars: 3, date: '2027-01-02T10:00:00.000Z' },
  ...{ version: '0.4.0', edition: EDITION },
};
const line = (modeId: string, results: SavedResult[] = [], runs: BestRun[] = []) =>
  bestLine(
    MODES.find(({ id }) => id === modeId)!,
    settings,
    results,
    runs,
  );

test('a match has points to beat, with the help and the speed they were made with', () => {
  expect(line('solo-match', [result('solo-match', 240), result('solo-match', 90)])).toEqual({
    title: 'Best 240',
    detail: 'Easy, calm speed',
  });
});

test('a score below zero is nothing to beat', () => {
  expect(line('solo-match', [result('solo-match', -40)])).toBeNull();
  expect(line('solo-match', [result('solo-match', 0)])).toBeNull();
});

test('a drill has its own number, and never the points of an old result', () => {
  expect(line('ramp-run', [result('ramp-run', 40)], [run])).toEqual({
    title: 'Best 9.70 s',
    detail: 'Hard, full speed',
  });
  expect(line('precision', [result('precision', 40)], [run])).toBeNull();
});

test('a drill with situations has the stars of all of them', () => {
  const cone = { ...run, modeId: 'last-seconds', situation: 'missing-cone', value: 100 };
  expect(line('last-seconds', [], [cone])).toEqual({ title: '3 of 24 stars', detail: '' });
});

test('a match against a bot has the matches won', () => {
  const against = (total: number): SavedResult =>
    result('bot-match', 100, {
      opponent: { robotId: 'tree-lifter', skill: settings.botSkill, total },
    });
  expect(line('bot-match', [against(50), against(150)])?.title).toBe('Won 1 of 2');
});

test('without anything to beat there is no line', () => {
  for (const { id } of MODES) expect(line(id)).toBeNull();
});
