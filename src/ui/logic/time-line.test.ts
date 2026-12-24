import { expect, test } from 'vitest';
import { clockAt, flagHeight, marksOf, shareOf } from './time-line';

const labels = (start: number, end: number, seconds: number | null): string[] =>
  marksOf({ start, end }, seconds).flatMap(({ label }) => label ?? []);

test('the numbers are those of the clock that the player saw', () => {
  expect(clockAt(10, 180)).toBe('2:50');
  expect(clockAt(75, null)).toBe('1:15');
  expect(labels(0, 180, 180)).toEqual(['3:00', '2:30', '2:00', '1:30', '1:00', '0:30', '0:00']);
  expect(labels(0, 10, 180)).toEqual(['3:00', '2:58', '2:56', '2:54', '2:52', '2:50']);
});

test('a long practice, of which the first minutes are forgotten, begins later', () => {
  const marks = labels(610, 910, null);
  expect(marks[0]).toBe('11:00');
  expect(marks.at(-1)).toBe('15:00');
});

test('after the last second there are no numbers, and none is there twice', () => {
  const marks = marksOf({ start: 0, end: 184 }, 180);
  expect(marks.at(-1)!.at).toBeCloseTo(180 / 184);
  for (const end of [0.4, 1, 3, 17, 29, 61, 95, 184]) {
    const shown = labels(0, end, 180);
    expect(new Set(shown).size, `${end} s`).toBe(shown.length);
    expect(shown.length).toBeLessThanOrEqual(8);
  }
});

test('nothing leaves the line, however short the recording is', () => {
  expect(shareOf(5, { start: 5, end: 5 })).toBe(0);
  expect(shareOf(0, { start: 2, end: 4 })).toBe(0);
  expect(shareOf(9, { start: 2, end: 4 })).toBe(1);
});

test('more points make a taller flag, for lost ones as for won ones', () => {
  expect(flagHeight(-100)).toBe(flagHeight(100));
  expect(flagHeight(100)).toBeGreaterThan(flagHeight(50));
  expect(flagHeight(900)).toBe(flagHeight(300));
});
