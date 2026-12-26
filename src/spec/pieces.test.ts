import { expect, test } from 'vitest';
import { CONE } from './pieces';

test('the centre of mass of a cone is where a thousand thin slices of it balance', () => {
  const { radius, tipRadius, height } = CONE;
  const slices = Array.from({ length: 1000 }, (_, i) => {
    const y = ((i + 0.5) / 1000) * height;
    return { y, area: (radius + ((tipRadius - radius) * y) / height) ** 2 };
  });
  const sum = (of: (slice: { y: number; area: number }) => number) =>
    slices.reduce((total, slice) => total + of(slice), 0);
  const balance = sum(({ y, area }) => y * area) / sum(({ area }) => area);
  expect(CONE.centerOfMass).toBeCloseTo(balance, 5);
  // Only a cone with a sharp tip has it at a quarter of its height.
  expect(CONE.centerOfMass).toBeGreaterThan(height / 4 + 0.005);
});
