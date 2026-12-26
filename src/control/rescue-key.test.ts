import { expect, test } from 'vitest';
import { RESCUE_HOLD_SECONDS, RescueKey } from './rescue-key';

const DT = 1 / 120;
const ENOUGH = RESCUE_HOLD_SECONDS * 120;

/** For so many steps the key is down or up. Returns how many rescues that asks for. */
function hold(key: RescueKey, steps: number, isDown = true, canDrive = true): number {
  let asked = 0;
  for (let i = 0; i < steps; i++) if (key.update(isDown, canDrive, DT)) asked += 1;
  return asked;
}
/** The match runs, and nobody has touched the key yet. */
function ready(): RescueKey {
  const key = new RescueKey();
  hold(key, 1, false);
  return key;
}

test('one step less than half a second asks for nothing, half a second does', () => {
  expect(ENOUGH).toBe(60);
  const key = ready();
  expect(hold(key, ENOUGH - 1)).toBe(0);
  expect(hold(key, 1, false)).toBe(0);
  expect(hold(key, ENOUGH - 1)).toBe(0);
  expect(hold(key, 1)).toBe(1);
});

test('many taps are never added up', () => {
  const key = ready();
  for (let tap = 0; tap < 50; tap++) expect(hold(key, 12) + hold(key, 1, false)).toBe(0);
});

test('a key that stays down asks once', () => {
  const key = ready();
  expect(hold(key, 20 * 120)).toBe(1);
  hold(key, 1, false);
  expect(hold(key, ENOUGH)).toBe(1);
});

test('the words come with the first step, stay for a reader and go when the rescue comes', () => {
  const key = ready();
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

test('a key that went down when it could mean nothing counts only when it is pressed again', () => {
  const early = new RescueKey();
  expect(hold(early, 5 * 120), 'down since before the start').toBe(0);
  expect(early.isTooShort).toBe(false);

  const impatient = ready();
  hold(impatient, 20, true, false);
  expect(hold(impatient, 5 * 120), 'pressed during a rescue').toBe(0);

  const back = ready();
  hold(back, ENOUGH - 1);
  back.forget();
  expect(back.isTooShort, 'words about a past that is gone').toBe(false);
  expect(hold(back, 5 * 120), 'still down after going back').toBe(0);

  for (const key of [early, impatient, back]) {
    hold(key, 1, false);
    expect(hold(key, ENOUGH - 1)).toBe(0);
    expect(hold(key, 1)).toBe(1);
  }
});
