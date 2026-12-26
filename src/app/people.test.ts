import { describe, expect, test } from 'vitest';
import { KEY_SETS, KEYS, keySet, SIDES } from '../control';
import type { Action } from '../control/types';
import { People } from './people';

const set = keySet('arrows');
const pressAll = (people: People, codes: readonly string[]): void =>
  codes.forEach((code) => people.press(code));

test('alone, a player has both sides of the keyboard for the one robot', () => {
  const people = People.alone('blue');
  expect(people.areTwo).toBe(false);
  pressAll(people, ['KeyW', 'ArrowLeft', 'ShiftRight']);
  expect(people.takeHands()).toEqual([
    { held: ['forward', 'left', 'slow'], pressed: expect.anything() },
  ]);
  expect(people.wish('KeyC')).toEqual({ for: 'camera', team: 'blue' });
  expect(people.wish('KeyT')).toEqual({ for: 'rescue', team: 'blue' });
  expect(people.wish('KeyO')).toBeNull();
});

describe.each(KEY_SETS)('two friends with the $id', (keys) => {
  test('each key reaches one robot, also when all of them are down', () => {
    const people = People.friends(keys);
    expect(people.areTwo).toBe(true);
    pressAll(
      people,
      SIDES.flatMap((side) => Object.keys(keys.keys[side])),
    );
    const everything = [...new Set(Object.values(KEYS))].sort();
    const hands = people.takeHands();
    expect(hands).toHaveLength(2);
    for (const { held, pressed } of hands) {
      expect([...held].sort()).toEqual(everything);
      expect([...pressed].sort()).toEqual(everything);
    }
  });

  test('one lets go, and the other one drives on', () => {
    const people = People.friends(keys);
    const code = (side: (typeof SIDES)[number], action: Action) =>
      Object.keys(keys.keys[side]).find((key) => keys.keys[side][key] === action)!;
    pressAll(
      people,
      SIDES.map((side) => code(side, 'forward')),
    );
    people.release(code('left', 'forward'));
    expect(people.takeHands().map(({ held }) => held)).toEqual([[], ['forward']]);
  });

  test('camera and rescue belong to the robot of whoever asks', () => {
    const people = People.friends(keys);
    const { left, right } = keys.page;
    expect(people.wish(left.camera)).toEqual({ for: 'camera', team: 'blue' });
    expect(people.wish(right.camera)).toEqual({ for: 'camera', team: 'red' });
    // The page does nothing with it: the match counts for how long it is down.
    expect(people.wish(left.rescue)).toBeNull();
    expect(people.press(right.rescue)).toBe(true);
    expect(people.takeHands().map(({ held }) => held)).toEqual([[], ['rescue']]);
    people.release(right.rescue);
    expect(people.takeHands().map(({ held }) => held)).toEqual([[], []]);
  });
});

describe('a crew', () => {
  test('is one pair of hands for the robot of the first player', () => {
    const people = People.crew(set, 'left', 'blue');
    pressAll(people, ['KeyW', 'ArrowUp', 'Enter']);
    expect(people.takeHands()).toEqual([
      { held: ['forward', 'arm-up', 'grip'], pressed: ['forward', 'arm-up', 'grip'] },
    ]);
    // Either of them may ask for a rescue.
    for (const side of SIDES) {
      people.clear();
      people.press(set.page[side].rescue);
      expect(people.takeHands()).toEqual([{ held: ['rescue'], pressed: ['rescue'] }]);
    }
  });

  test.each(SIDES)(
    'with the driver on the %s, nobody has a key for the work of the other',
    (driver) => {
      const wheels: readonly Action[] = ['forward', 'back', 'left', 'right', 'slow'];
      const people = People.crew(set, driver, 'red');
      for (const side of SIDES) {
        pressAll(people, Object.keys(set.keys[side]));
        const { held } = people.takeHands()[0]!;
        expect(held).not.toEqual([]);
        expect(held.every((action) => wheels.includes(action) === (side === driver))).toBe(true);
        people.clear();
      }
    },
  );
});

test('nobody holds anything after a pause', () => {
  const people = People.friends(set);
  pressAll(people, ['KeyW', 'ArrowUp', 'Enter']);
  people.clear();
  expect(people.takeHands()).toEqual([
    { held: [], pressed: [] },
    { held: [], pressed: [] },
  ]);
});

test('Shift goes up without a word, and the robot is not slow for ever', () => {
  const people = People.alone('red');
  pressAll(people, ['ShiftLeft', 'ShiftRight', 'KeyW']);
  people.releaseShift();
  expect(people.takeHands()[0]!.held).toEqual(['forward']);
});
