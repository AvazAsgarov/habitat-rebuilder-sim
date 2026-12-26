import { expect, test } from 'vitest';
import {
  formatChange,
  formatClock,
  formatCount,
  formatDate,
  formatMeasure,
  formatMoment,
  formatPoints,
} from './format';

test.each([
  [180, '3:00'],
  [179.999, '3:00'],
  [179, '2:59'],
  [60.2, '1:01'],
  [60, '1:00'],
  [9.5, '0:10'],
  [0.01, '0:01'],
  [0, '0:00'],
  [-0.4, '0:00'],
])('%d seconds left reads %s', (seconds, text) => {
  expect(formatClock(seconds)).toBe(text);
});

test('points carry a real minus sign and zero has none', () => {
  expect(formatPoints(-300)).toBe('\u2212300');
  expect(formatPoints(140)).toBe('140');
  expect(formatPoints(-0)).toBe('0');
  expect(formatChange(30)).toBe('+30');
  expect(formatChange(-50)).toBe('\u221250');
});

test('the number of a drill never looks better than it was', () => {
  expect(formatMeasure(28.99, 'mm')).toBe('28');
  expect(formatMeasure(29, 'mm')).toBe('29');
  expect(formatMeasure(10.101, 's')).toBe('10.11');
  expect(formatMeasure(10.1, 's')).toBe('10.10');
  expect(formatMeasure(80, 'points')).toBe('+80');
  expect(formatMeasure(0, 'points')).toBe('0');
});

test('a moment uses the clock the player saw', () => {
  expect(formatMoment(72.4, 180)).toBe('1:48 left');
  expect(formatMoment(181, 180)).toBe('0:00 left');
  expect(formatMoment(72.9, null)).toBe('after 1:12');
});

test('dates are short and survive damaged data', () => {
  expect(formatDate(new Date(2026, 11, 4, 9, 5).toISOString())).toBe('4 Dec, 09:05');
  expect(formatDate('yesterday')).toBe('');
});

test('counts have a plural', () => {
  expect(formatCount(1, 'tree')).toBe('1 tree');
  expect(formatCount(0, 'tree')).toBe('0 trees');
  expect(formatCount(2, 'penalty', 'penalties')).toBe('2 penalties');
});
