import { expect, test } from 'vitest';
import { SKILLS } from '../../progress';
import { COLUMNS, placeOf, wayBetween } from './path-map';

const places = SKILLS.map((_, index) => placeOf(index));

test('every skill has its place on the map, with room for its name below', () => {
  for (const { x, y } of places) {
    expect(x).toBeGreaterThan(10);
    expect(x).toBeLessThan(90);
    expect(y).toBeGreaterThan(20);
    expect(y).toBeLessThan(90);
  }
});

test('the way turns round at the end of a row, and what comes later is farther away', () => {
  const [last, first] = [places[COLUMNS - 1]!, places[COLUMNS]!];
  expect(first.isBack).toBe(true);
  expect(first.x).toBeGreaterThan(places[COLUMNS + 1]!.x);
  expect(first.y).toBeLessThan(last.y);
  expect(first.size).toBeLessThan(last.size);
  expect(wayBetween(places[0]!, places[1]!)).toContain('H');
  expect(wayBetween(last, first)).toContain('C');
});
