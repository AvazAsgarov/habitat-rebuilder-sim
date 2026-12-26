import { describe, expect, test } from 'vitest';
import { crewKeys, KEY_SETS, keySet, KEYS, SIDES } from './index';
import type { Action } from './types';

const ALL = [...new Set(Object.values(KEYS))].sort();
const WHEELS = ['back', 'forward', 'left', 'right', 'slow'];
const actionsOf = (keys: Readonly<Record<string, Action>>): Action[] =>
  [...new Set(Object.values(keys))].sort();

describe.each(KEY_SETS)('the key set $title', (set) => {
  test('lets each of the two do everything that one player can', () => {
    for (const side of SIDES) expect(actionsOf(set.keys[side])).toEqual(ALL);
  });

  test('has no key twice, neither for the robots nor for the page', () => {
    const codes = [
      ...SIDES.flatMap((side) => [
        ...Object.keys(set.keys[side]),
        ...Object.values(set.page[side]),
      ]),
      ...Object.values(set.both),
    ];
    expect(new Set(codes).size).toBe(codes.length);
  });

  test('works on every layout and without a block of numbers', () => {
    const codes = SIDES.flatMap((side) => Object.keys(set.keys[side]));
    for (const code of codes) {
      expect(code).not.toMatch(/^(Numpad|Alt|Control|Meta|Intl|CapsLock)/);
    }
  });

  test('uses only one of the two Shift keys, because Windows mixes them up', () => {
    const codes = SIDES.flatMap((side) => Object.keys(set.keys[side]));
    expect(codes.filter((code) => code.startsWith('Shift'))).toEqual(['ShiftLeft']);
  });

  test.each(SIDES)(
    'gives the wheels to the driver on the %s, and the hand to the other',
    (side) => {
      const keys = crewKeys(set, side);
      const other = side === 'left' ? 'right' : 'left';
      expect(actionsOf(keys[side])).toEqual(WHEELS);
      expect(actionsOf(keys[other])).toEqual(ALL.filter((action) => !WHEELS.includes(action)));
      // Nobody gets a key that belongs to the neighbour.
      for (const one of SIDES) {
        for (const code of Object.keys(keys[one])) expect(set.keys[one]).toHaveProperty(code);
      }
    },
  );
});

test('whoever has practised alone finds the same keys on the left', () => {
  for (const { keys } of KEY_SETS) {
    for (const [code, action] of Object.entries(KEYS)) {
      if (!/^Arrow|ShiftRight/.test(code)) expect(keys.left[code]).toBe(action);
    }
  }
});

test('an unknown set is the usual one', () => {
  expect(keySet('letters').id).toBe('letters');
  expect(keySet('gone')).toBe(KEY_SETS[0]);
});
