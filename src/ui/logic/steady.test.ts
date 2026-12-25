import { expect, test } from 'vitest';
import type { GoalLine } from './goal';
import { createSteadyLine, STEADY_MS } from './steady';

const line = (text: string, ...keys: string[]): GoalLine => ({ text, keys });
const SET = line('Set it in:', '4', 'Space', '3');
const LIFT = line('Lift the hand:', '3');
const NEXT = line('Drive on.');

/** What the player reads at each moment, in the order [milliseconds, wanted line]. */
function read(...wanted: [number, GoalLine][]): string[] {
  const steady = createSteadyLine();
  return wanted.map(([now, one]) => steady(one, now).text);
}

test('the first line shows at once', () => {
  expect(read([5000, SET])).toEqual([SET.text]);
});

test('a line that comes back for a moment never shows', () => {
  // Let go: for 0.2 s the block still leans on the hand.
  expect(read([0, LIFT], [1000, SET], [1200, SET], [1216, LIFT], [2000, LIFT])).toEqual(
    Array(5).fill(LIFT.text),
  );
});

test('a new line shows once it has lasted, and then stands as long at least', () => {
  expect(read([0, SET], [100, LIFT], [100 + STEADY_MS - 1, LIFT], [100 + STEADY_MS, LIFT])).toEqual(
    [...[SET.text, SET.text, SET.text, LIFT.text]],
  );
  const steady = createSteadyLine();
  let shown = steady(SET, 0);
  let since = 0;
  // Another line is wanted in every picture for a while, then each one for a little longer.
  for (let now = 16; now < 6000; now += 16) {
    const wanted = [LIFT, NEXT, SET][Math.floor(now / (now < 2000 ? 16 : 350)) % 3]!;
    const next = steady(wanted, now);
    if (next.text === shown.text) continue;
    expect(now - since).toBeGreaterThanOrEqual(STEADY_MS);
    [shown, since] = [next, now];
  }
  expect(since).toBeGreaterThan(5000);
});

test('the same words with other keys are another line', () => {
  const steady = createSteadyLine();
  steady(line('Take it:', '1'), 0);
  steady(line('Take it:', '2'), 10);
  expect(steady(line('Take it:', '2'), 10 + STEADY_MS).keys).toEqual(['2']);
});
