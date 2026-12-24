import { expect, test } from 'vitest';
import { Swing } from './swing';

const DT = 1 / 120;

/** What the swing asks for in each step of so many seconds. */
const during = (swing: Swing, seconds: number, yawRate: number, direction = 1) =>
  Array.from({ length: Math.round(seconds / DT) }, () => swing.power(direction, yawRate, DT));

test('a robot that turns needs no swing', () => {
  expect(new Set(during(new Swing(), 3, 0.6))).toEqual(new Set([null]));
});

test('a stuck robot turns back a little and comes again with full power', () => {
  const swing = new Swing();
  const orders = during(swing, 1.2, 0, -1);
  const waited = orders.indexOf(1) * DT;
  const back = orders.filter((order) => order === 1).length * DT;
  const forward = orders.filter((order) => order === -1).length * DT;
  expect(waited).toBeCloseTo(0.4, 1);
  expect(back).toBeCloseTo(0.25, 1);
  expect(forward).toBeCloseTo(0.5, 1);
  // Free by now: the usual program takes over.
  expect(new Set(during(swing, 1, -2, -1))).toEqual(new Set([null]));
});

test('it forgets when the key is let go', () => {
  const swing = new Swing();
  during(swing, 0.5, 0);
  swing.forget();
  expect(swing.power(1, 0, DT)).toBeNull();
});
