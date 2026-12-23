import { expect, test } from 'vitest';
import type { Vec2 } from '../shared/math';
import { apart, convexHull, nearestSpot, outlineOf, shifted } from './geometry';

const SQUARE = outlineOf({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 });

test('the outline leaves out points inside it and on its sides', () => {
  const hull = convexHull([...SQUARE, [0.5, 0.5], [0.5, 0], [0, 0], [0.2, 0.9]]);
  expect(hull).toHaveLength(4);
  expect(new Set(hull.map(String))).toEqual(new Set(SQUARE.map(String)));
});

test('outlines are apart when a gap runs between them, whatever their direction', () => {
  const square = convexHull(SQUARE);
  const diamond = convexHull([
    [0.5, 0],
    [1, 0.5],
    [0.5, 1],
    [0, 0.5],
  ]);
  expect(apart(square, convexHull(shifted(SQUARE, 1.2, 0)), 0.1)).toBe(true);
  expect(apart(square, convexHull(shifted(SQUARE, 1.05, 0)), 0.1)).toBe(false);
  expect(apart(square, shifted(diamond, 0.8, 0.8))).toBe(true);
  expect(apart(square, shifted(diamond, 0.6, 0.6))).toBe(false);
});

test('the nearest free spot is the start itself or the closest one around it', () => {
  expect(nearestSpot([1, 2], () => true)).toEqual([1, 2]);
  const beyond = nearestSpot([0, 0], ([x]) => x > 0.5) as Vec2;
  expect(beyond[0]).toBeCloseTo(0.51, 6);
  expect(beyond[1]).toBeCloseTo(0, 6);
  expect(nearestSpot([0, 0], () => false)).toBeNull();
});
