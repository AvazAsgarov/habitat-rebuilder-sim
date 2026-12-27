import { expect, test } from 'vitest';
import { scene, DRIVES } from '../rules/testing/scene';
import { laterBy, REACH_SECONDS, RescueWatch } from './rescues';

const RATE = 120;

/** Shows it a match in which Red is rescued from 2 to 7 s. */
function watched(): { readonly watch: RescueWatch; to(time: number): void } {
  const watch = new RescueWatch();
  let step = 0;
  return {
    watch,
    to(time) {
      for (; step < time * RATE; step++) {
        const now = step / RATE;
        const rescueIn = now >= 2 && now < 7 ? 7 - now : null;
        watch.watch(
          scene()
            .robot('blue', 30, 76, DRIVES)
            .robot('red', 90, 50, { ...DRIVES, rescueIn })
            .state(now),
        );
      }
    },
  };
}

test('a rescue is there from its first step until the hands are gone, and not before', () => {
  const { watch, to } = watched();
  to(2);
  expect(watch.at(2 - 1 / RATE)).toBeUndefined();
  to(2 + 1 / RATE);
  expect(watch.at(2)).toEqual({ red: { since: 0 } });
  to(6);
  expect(watch.at(6)).toEqual({ red: { since: 4 } });
  to(8);
  expect(watch.at(7.2)).toEqual({
    red: { since: expect.closeTo(5.2, 6), over: expect.closeTo(0.2, 6) },
  });
  expect(watch.at(7 + REACH_SECONDS)).toBeUndefined();
});

test('whoever goes back in time finds the rescue that ran then', () => {
  const { watch, to } = watched();
  to(3);
  const then = watch.save();
  to(9);
  watch.restore(then);
  expect(watch.at(3)).toEqual({ red: { since: 1 } });
});

test('between two recorded moments the hands move on', () => {
  const rescues = { blue: { since: 1 }, red: { since: 5.1, over: 0.1 } };
  expect(laterBy(rescues, 0.01)).toEqual({
    blue: { since: 1.01 },
    red: { since: expect.closeTo(5.11, 6), over: expect.closeTo(0.11, 6) },
  });
});
