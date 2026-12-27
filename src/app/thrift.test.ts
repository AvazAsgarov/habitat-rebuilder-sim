import { beforeEach, expect, test } from 'vitest';
import { Thrift } from './thrift';

let clock = 0;
beforeEach(() => (clock = 0));

/** Pictures that are drawn in one second, on a screen that shows so many. */
function drawnBy(thrift: Thrift, screen = 60): number {
  let drawn = 0;
  for (let i = 0; i < screen; i++, clock += 1000 / screen) if (!thrift.skips(clock)) drawn += 1;
  return drawn;
}

/** News once in 100 ms, late or not. */
function hear(thrift: Thrift, ...late: readonly (readonly [seconds: number, isLate: boolean])[]) {
  for (const [seconds, isLate] of late) {
    for (const end = clock + seconds * 1000; clock < end; clock += 100) thrift.hear(isLate, clock);
  }
}

test('draws every picture as long as the match keeps up, or is late only now and then', () => {
  const thrift = new Thrift();
  expect(drawnBy(thrift)).toBe(60);
  hear(thrift, [3.5, true], [0.1, false], [3.5, true], [20, false]);
  expect(drawnBy(thrift)).toBe(60);
});

test('draws half of them once the match has been late for a while, and stays with it', () => {
  const thrift = new Thrift();
  hear(thrift, [5, true]);
  expect(drawnBy(thrift)).toBe(30);
  hear(thrift, [30, false]);
  expect(drawnBy(thrift)).toBe(30);
  // A quick screen shows no more than 40 a second, and a slow one loses none.
  expect(drawnBy(thrift, 144)).toBeLessThanOrEqual(40);
  expect(drawnBy(thrift, 30)).toBe(30);
});
