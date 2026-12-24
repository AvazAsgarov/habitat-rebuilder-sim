import { expect, test } from 'vitest';
import type { RobotMeasurement } from '../../src/robots/measured';
import { END_MARK, fillIn, markdownTable, START_MARK } from './table';

const SAMPLE: RobotMeasurement = {
  robotId: 'digger',
  matches: 4,
  expert: { points: 610, trees: 4.2, lowest: 560, highest: 700 },
  learner: { points: 300, trees: 2, lowest: 0, highest: 430 },
  secondsPerTree: 36,
  tripsPerTree: 3,
  keysPerTree: 18,
  allowedMissMm: 16,
};

test('the table has one column for each robot', () => {
  const lines = markdownTable([SAMPLE, { ...SAMPLE, robotId: 'crane' }], (id) => `The ${id}`);
  expect(lines.split('\n').slice(0, 3)).toEqual([
    '| Measured | The digger | The crane |',
    '| --- | --- | --- |',
    '| Points, exact driver | **610** (560 to 700) | **610** (560 to 700) |',
  ]);
  expect(lines).toContain('| How far the hand may miss a piece | 16 mm | 16 mm |');
});

test('a new table replaces the old one and nothing else', () => {
  const page = (table: string) =>
    `# Robots\n\n${START_MARK}\n\n${table}\n\n${END_MARK}\n\nMore text.\n`;
  expect(fillIn(page('old'), 'new')).toBe(page('new'));
  expect(fillIn(fillIn(page('old'), 'new'), 'new')).toBe(page('new'));
  expect(fillIn(`Text ${START_MARK}${END_MARK}`, 'new')).toBe(
    `Text ${START_MARK}\n\nnew\n\n${END_MARK}`,
  );
});

test('a page without the marks stays as it is', () => {
  expect(fillIn('No table here.', 'new')).toBe('No table here.');
  expect(fillIn(`${END_MARK} ${START_MARK}`, 'new')).toBe(`${END_MARK} ${START_MARK}`);
});
