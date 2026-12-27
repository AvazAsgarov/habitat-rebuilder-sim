import { expect, test } from 'vitest';
import { blendDents } from './blend';

const dent = (...values: number[]): Float32Array => new Float32Array(values);
const near = (list: Float32Array | undefined, ...values: number[]): void => {
  expect(list).toHaveLength(values.length);
  values.forEach((value, i) => expect(list![i], `number ${i}`).toBeCloseTo(value, 6));
};

test('a dent moves and gets deeper between two pictures', () => {
  const [a, b] = [dent(0.01, 0, 0, 0, -0.002, 0), dent(0.03, 0, 0, 0, -0.002, 0)];
  near(blendDents(a, b, 0.25), 0.015, 0, 0, 0, -0.002, 0);
  expect(blendDents(a, b, 0)).toEqual(a);
  expect(blendDents(a, b, 1)).toEqual(b);
});

test('a dent that begins or ends stays at its place and only changes its depth', () => {
  const b = dent(0.03, 0.01, 0, 0, -0.002, 0, 0, 0, 0, 0, 0, 0);
  near(blendDents(undefined, b, 0.5), 0.03, 0.01, 0, 0, -0.001, 0, 0, 0, 0, 0, 0, 0);
  near(blendDents(b, undefined, 0.75), 0.03, 0.01, 0, 0, -0.0005, 0, 0, 0, 0, 0, 0, 0);
  // Two dents of different depth: the place is closer to the deeper one.
  const shallow = dent(0, 0, 0, 0, -0.001, 0, 0, 0, 0, 0, 0, 0);
  near(blendDents(shallow, b, 0.5), 0.02, 0.01 * (2 / 3), 0, 0, -0.0015, 0, 0, 0, 0, 0, 0, 0);
});

test('without any dent there is no list', () => {
  for (const share of [0, 0.5, 1]) expect(blendDents(undefined, undefined, share)).toBeUndefined();
});
