import { expect, test } from 'vitest';
import type { Vec2 } from '../../shared/math';
import { boxAt, gapBetween, turned, type Outline } from './outline';

const box = { front: 0.2, back: -0.1, side: 0.1 };
const at = (x: number, z: number, heading = 0): Outline => boxAt(box, { x, z, heading });

test('measures the air between two robots', () => {
  expect(gapBetween(at(0, 0), at(1, 0))).toBeCloseTo(0.7);
  expect(gapBetween(at(0, 0), at(0, 0.5))).toBeCloseTo(0.3);
  // The front corners are 0.2 to the right and 0.3 ahead of each other.
  expect(gapBetween(at(0, 0), at(0.6, -0.4))).toBeCloseTo(Math.hypot(0.3, 0.2));
});

test('robots that overlap have no gap, even when no corner is inside the other one', () => {
  expect(gapBetween(at(0, 0), at(0.1, 0.05))).toBe(0);
  const long: Outline = boxAt({ front: 1, back: -1, side: 0.02 }, { x: 0, z: 0, heading: 0 });
  expect(gapBetween(long, turned(long, [0, 0], Math.PI / 2))).toBe(0);
});

test('turning to the left takes the front from the right side to the containers', () => {
  const quarter = turned(at(0, 0), [0, 0], Math.PI / 2);
  const same = at(0, 0, Math.PI / 2);
  quarter.forEach(([x, z]: Vec2, i) => {
    expect(x).toBeCloseTo(same[i]![0]);
    expect(z).toBeCloseTo(same[i]![1]);
  });
  expect(Math.min(...quarter.map(([, z]) => z))).toBeCloseTo(-box.front);
});
