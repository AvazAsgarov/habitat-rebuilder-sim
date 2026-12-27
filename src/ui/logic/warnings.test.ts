import { expect, test } from 'vitest';
import {
  carriedLook,
  coneHint,
  containerHint,
  fallenHint,
  handHint,
  holdHint,
  isFinalStretch,
  looseLook,
} from './warnings';

test('a counter warns at the limit, before the rule is broken', () => {
  const states = (counts: number[], lookOf: (count: number) => { state: string }) =>
    counts.map((count) => lookOf(count).state);
  const carried = (count: number) => carriedLook(count, false);
  expect(states([0, 1, 2, 3, 4], carried)).toEqual(['calm', 'calm', 'calm', 'full', 'over']);
  const early = (count: number) => looseLook(count, false);
  expect(states([0, 2, 3, 4, 9], early)).toEqual(['calm', 'calm', 'full', 'over', 'over']);
  expect(early(2).text).toBe('2 of 3');
});

test('in the last seconds loose pieces show what they are about to cost', () => {
  expect(looseLook(0, true)).toEqual({ state: 'calm', text: '0 of 3' });
  expect(looseLook(1, true)).toEqual({ state: 'full', text: '\u221250' });
  expect(looseLook(4, true)).toEqual({ state: 'over', text: '\u2212200' });
});

test('so do the pieces in the hand, which cost as much when it still holds them at 0:00', () => {
  expect(carriedLook(0, true)).toEqual(carriedLook(0, false));
  expect(carriedLook(2, true)).toEqual({ state: 'full', text: '\u2212100' });
  expect(carriedLook(2, false)).toEqual({ state: 'calm', text: '2 of 3' });
});

test('the last 30 seconds begin when the clock shows 0:30', () => {
  expect(isFinalStretch(30.01)).toBe(false);
  expect(isFinalStretch(30)).toBe(true);
  expect(isFinalStretch(0)).toBe(true);
  expect(isFinalStretch(null)).toBe(false);
});

test('the hint for a robot on a cone says the way off first, then the rescue and its price', () => {
  expect(coneHint('back', false)).toBe('On a cone? Drive back. Still stuck? Press T (\u221250).');
  expect(coneHint('forward', false)).toContain('Drive forward.');
  expect(coneHint('back', true)).toBe(
    'On a cone? Drive back. Still stuck? Start again with Backspace.',
  );
});

test('the hint for a low hand at the bumper names the key that lifts it on this level', () => {
  expect(handHint('easy')).toBe('The hand is too low for the bumper. Lift it with 3.');
  expect(handHint('medium')).toBe(handHint('easy'));
  expect(handHint('hard')).toBe('The hand is too low for the bumper. Lift it with E.');
});

test('the hint for a hand that is still in a container names the same key', () => {
  expect(containerHint('easy')).toBe('The hand is still in the container. Lift it with 3.');
  expect(containerHint('hard')).toBe('The hand is still in the container. Lift it with E.');
});

test('the hint for a robot that has fallen over says what gets it up, and the price', () => {
  const now = { remaining: 100, isRescueFree: false };
  expect(fallenHint(now, false)).toBe(
    'Your robot has fallen over. Press T to lift it up (\u221250).',
  );
  expect(fallenHint({ ...now, remaining: null }, false)).toBe(fallenHint(now, false));
  expect(fallenHint({ ...now, isRescueFree: true }, false)).toContain('(free here).');
  // In a drill a rescue ends the run, so it has no price.
  expect(fallenHint(now, true)).toBe('Your robot has fallen over. Start again with Backspace.');
});

test('near the end nobody is told to pay for a rescue that no longer pays', () => {
  const late = { remaining: 24, isRescueFree: false };
  expect(fallenHint(late, false)).toBe('Your robot has fallen over. Too late for a rescue.');
  expect(fallenHint({ ...late, remaining: 25 }, false)).toContain('Press T');
  expect(fallenHint({ ...late, isRescueFree: true }, false)).toContain('Press T');
});

test('the hint for a robot that something holds names the key', () => {
  expect(holdHint('back')).toBe('Something holds the robot. Drive back with S.');
  expect(holdHint('forward')).toBe('Something holds the robot. Drive forward with W.');
});
