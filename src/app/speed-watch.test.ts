import { expect, test } from 'vitest';
import { SpeedWatch } from './speed-watch';

/** Seconds at which the line is on the screen, asked once per second. */
function seconds(
  length: number,
  fps: (second: number) => number,
  remaining: (second: number) => number | null = () => null,
  watch = new SpeedWatch(),
): number[] {
  return Array.from({ length }, (_, second) => second).filter((second) =>
    watch.update(fps(second), remaining(second), second * 1000),
  );
}

test('a picture that stays slow brings the line once per match', () => {
  const watch = new SpeedWatch();
  const match = (): number[] =>
    seconds(
      100,
      () => 25,
      () => null,
      watch,
    );
  const once = Array.from({ length: 12 }, (_, i) => i + 8);
  expect(match()).toEqual(once);
  watch.start();
  expect(match()).toEqual(once);
});

test('a short stumble and nearly 40 pictures per second stay without a word', () => {
  expect(seconds(60, (second) => (second % 8 === 7 ? 50 : 20))).toEqual([]);
  expect(seconds(60, () => 37)).toEqual([]);
});

test('the line keeps out of the last 30 seconds, also when it is already there', () => {
  expect(
    seconds(
      60,
      () => 25,
      (second) => 37 - second,
    ),
  ).toEqual([]);
  expect(
    seconds(
      60,
      () => 25,
      (second) => 41 - second,
    ),
  ).toEqual([8, 9, 10]);
});

test('a pause does not count as a slow picture', () => {
  const watch = new SpeedWatch();
  expect(
    seconds(
      6,
      () => 25,
      () => null,
      watch,
    ),
  ).toEqual([]);
  expect(watch.update(25, null, 60_000)).toBe(false);
  expect(watch.update(25, null, 61_000)).toBe(false);
});
