import { expect, test, vi } from 'vitest';

vi.stubGlobal('WheelEvent', { DOM_DELTA_PIXEL: 0 });
const { wheelFactor } = await import('./pointer');

test('rolling towards you goes back, rolling away comes nearer, and both cancel out', () => {
  expect(wheelFactor(100, 0, false)).toBeGreaterThan(1);
  expect(wheelFactor(-100, 0, false)).toBeLessThan(1);
  expect(wheelFactor(100, 0, false) * wheelFactor(-100, 0, false)).toBeCloseTo(1, 9);
});

test('a browser that counts lines feels like one that counts pixels', () => {
  expect(wheelFactor(3, 1, false)).toBeCloseTo(wheelFactor(100, 0, false), 2);
});

test('a wild swipe is only a big step', () => {
  expect(wheelFactor(-5000, 0, false)).toBeGreaterThan(0.6);
});
