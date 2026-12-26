import { expect, test } from 'vitest';
import { RESCUE_HOLD_SECONDS, RescueKey } from './rescue-key';

const DT = 1 / 120;
const ENOUGH = RESCUE_HOLD_SECONDS * 120;

/** For so many steps the key is down or up. Returns how many rescues that asks for. */
function hold(key: RescueKey, steps: number, isDown = true): number {
  let asked = 0;
  for (let i = 0; i < steps; i++) if (key.update(isDown, DT)) asked += 1;
  return asked;
}

test('one step less than half a second asks for nothing, half a second does', () => {
  expect(ENOUGH).toBe(60);
  const key = new RescueKey();
  expect(hold(key, ENOUGH - 1)).toBe(0);
  expect(hold(key, 1, false)).toBe(0);
  expect(hold(key, ENOUGH - 1)).toBe(0);
  expect(hold(key, 1)).toBe(1);
});

test('many taps are never added up', () => {
  const key = new RescueKey();
  for (let tap = 0; tap < 50; tap++) expect(hold(key, 12) + hold(key, 1, false)).toBe(0);
});

test('a key that stays down asks once', () => {
  const key = new RescueKey();
  expect(hold(key, 20 * 120)).toBe(1);
  hold(key, 1, false);
  expect(hold(key, ENOUGH)).toBe(1);
});

test('the words come with the first step, stay for a reader and go when the rescue comes', () => {
  const key = new RescueKey();
  expect(key.isTooShort).toBe(false);
  hold(key, 1);
  expect(key.isTooShort).toBe(true);
  hold(key, 120, false);
  expect(key.isTooShort, 'a second after a tap').toBe(true);
  hold(key, 120, false);
  expect(key.isTooShort, 'two seconds after a tap').toBe(false);
  hold(key, ENOUGH);
  expect(key.isTooShort, 'now the rescue says what happens').toBe(false);
});
