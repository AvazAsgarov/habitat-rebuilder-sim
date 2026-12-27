import { expect, test } from 'vitest';
import { AimGuide } from './aim';

/** The size of the ring after a tenth of a second, at so many pictures per second. */
function radiusAt(rate: number): number {
  const guide = new AimGuide();
  for (let i = 0; i < rate / 10; i++) {
    const ring = { radius: 0.08, height: 0, slope: 0 };
    guide.place({ from: [0, 0.3, 0], middle: [0, 0.2, 0], to: [0, 0, 0], ring }, 1 / rate);
  }
  return guide['radius'].value;
}

test('the ring grows as fast on a fast screen as on a slow one', () => {
  expect(radiusAt(60)).toBeGreaterThan(0.06);
  expect(radiusAt(60)).toBeLessThan(0.08);
  for (const rate of [30, 120, 240]) expect(radiusAt(rate)).toBeCloseTo(radiusAt(60), 9);
});
