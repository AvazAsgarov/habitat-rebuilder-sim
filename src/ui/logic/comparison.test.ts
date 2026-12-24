import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import type { RobotMeasurement } from '../../robots/measured';
import { compareRobots, type ComparisonRow } from './comparison';

/** Invented numbers: these tests are about the table, not about the robots. */
const measured = (index: number, change: Partial<RobotMeasurement> = {}): RobotMeasurement => ({
  robotId: ROBOTS[index]!.id,
  expert: { points: 400, trees: 3, lowest: 400, highest: 400 },
  learner: { points: 200, trees: 1, lowest: 200, highest: 200 },
  secondsPerTree: 40,
  tripsPerTree: 2,
  keysPerTree: 12,
  allowedMissMm: 10,
  ...change,
});
const row = (rows: readonly ComparisonRow[], title: string): ComparisonRow =>
  rows.find((candidate) => candidate.title === title)!;
const best = ({ cells }: ComparisonRow) => cells.map((cell) => cell?.best ?? null);

test('marks the highest value where more is better and the lowest where less is', () => {
  const { table: rows } = compareRobots(ROBOTS, [
    measured(0, { secondsPerTree: 60, allowedMissMm: 25 }),
    measured(1, { secondsPerTree: 20, allowedMissMm: 5 }),
    measured(2),
  ]);
  expect(best(row(rows, 'Time for a tree'))).toEqual([false, true, false]);
  expect(best(row(rows, 'Room for error'))).toEqual([true, false, false]);
});

test('values that look the same share the mark, and no mark appears where all are the same', () => {
  const { table: rows } = compareRobots(ROBOTS, [
    measured(0, { secondsPerTree: 20.4 }),
    measured(1, { secondsPerTree: 19.8 }),
    measured(2),
  ]);
  expect(best(row(rows, 'Time for a tree'))).toEqual([true, true, false]);
  expect(best(row(rows, 'Trips for a tree'))).toEqual([false, false, false]);
});

test('finds the numbers of a robot in any order and leaves a gap where there are none', () => {
  const { table: rows } = compareRobots(ROBOTS, [
    measured(2, { keysPerTree: 9 }),
    measured(0, { keysPerTree: 18 }),
  ]);
  const { cells } = row(rows, 'Keys for a tree');
  expect(cells.map((cell) => cell?.text ?? null)).toEqual(['18', null, '9']);
  expect(cells.map((cell) => cell?.best ?? null)).toEqual([false, null, true]);
});

test('expert and learner share one scale, and a score below zero has no bar', () => {
  const { table: rows } = compareRobots(ROBOTS, [
    measured(0, {
      expert: { points: 800, trees: 5.04, lowest: 690, highest: 980 },
      learner: { points: -60, trees: 0, lowest: -300, highest: 90.4 },
    }),
    measured(1),
    measured(2),
  ]);
  expect(row(rows, 'Points with an expert').cells.map((cell) => cell!.share)).toEqual([
    1, 0.5, 0.5,
  ]);
  const [below, half] = row(rows, 'Points with a learner').cells;
  expect(row(rows, 'Points with an expert').cells[0]!.detail).toBe('5 trees, 690 to 980');
  expect(below).toMatchObject({
    text: '\u221260',
    detail: '0 trees, \u2212300 to 90',
    share: 0,
  });
  expect(half).toMatchObject({ text: '200', detail: '1 tree', share: 0.25 });
});

test('a longer bar is always better, also where less is better', () => {
  const { table: rows } = compareRobots(ROBOTS, [
    measured(0, { secondsPerTree: 60 }),
    measured(1, { secondsPerTree: 30 }),
    measured(2, { secondsPerTree: 40 }),
  ]);
  expect(row(rows, 'Time for a tree').cells.map((cell) => cell!.share)).toEqual([0.5, 1, 0.75]);
  for (const { cells } of rows) {
    const marked = cells.filter((cell) => cell!.best);
    for (const cell of marked) expect(cell!.share).toBe(Math.max(...cells.map((c) => c!.share)));
  }
});

test('matches that all ended the same have no spread to show', () => {
  const { table: rows } = compareRobots(ROBOTS, [measured(0)]);
  expect(row(rows, 'Points with an expert').cells[0]!.detail).toBe('3 trees');
});

test('without any measurement the load and the design still can be compared', () => {
  const { table, profile } = compareRobots(ROBOTS, []);
  expect(table.map(({ title }) => title)).toEqual(['Pieces in one trip', 'Motors and servos']);
  expect(row(table, 'Pieces in one trip').cells.map((cell) => cell!.text)).toEqual(
    ROBOTS.map((robot) => String(robot.capacity)),
  );
  expect(profile).toEqual(table);
});

test('the numbers of one robot are the ones of the table', () => {
  const { table, profile } = compareRobots(ROBOTS, [measured(0), measured(1), measured(2)]);
  expect(profile.length).toBeGreaterThan(3);
  for (const entry of profile) expect(row(table, entry.title)).toEqual(entry);
});
