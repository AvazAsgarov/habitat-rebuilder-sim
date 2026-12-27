import { expect, test } from 'vitest';
import { crewKeys, KEY_SETS, keySet, SIDES } from '../../control';
import { DEFAULT_SETTINGS, friendOn } from '../../progress';
import { ROBOTS } from '../../robots';
import { KEYBOARD, KEYBOARD_SIZE } from './keyboard-plan';
import { keyZones } from './key-zones';
import { peopleOf } from './people';

const [classBot, treeLifter] = ROBOTS;
const zonesOf = (setId: string, change: Partial<typeof DEFAULT_SETTINGS> = {}) =>
  keyZones(keySet(setId), peopleOf({ ...DEFAULT_SETTINGS, ...change }, ROBOTS));

test('no two keys of the drawing lie on each other, and all lie inside', () => {
  for (const [at, key] of KEYBOARD.entries()) {
    expect(key.x + key.width).toBeLessThanOrEqual(KEYBOARD_SIZE.width);
    for (const other of KEYBOARD.slice(at + 1)) {
      const isApart =
        key.y !== other.y || key.x + key.width <= other.x || other.x + other.width <= key.x;
      expect(isApart, `${key.code} and ${other.code}`).toBe(true);
    }
  }
});

test('every key that two people need is in the drawing', () => {
  const drawn = KEYBOARD.map(({ code }) => code);
  for (const set of KEY_SETS) {
    for (const side of SIDES) {
      const own = [...Object.keys(set.keys[side]), ...Object.values(set.page[side])];
      expect(drawn).toEqual(expect.arrayContaining(own));
    }
  }
});

test('two friends have the same things on their own side, each in the own colour', () => {
  for (const { id, keys } of KEY_SETS) {
    const { uses } = zonesOf(id);
    for (const [side, owner] of [
      ['left', 'blue'],
      ['right', 'red'],
    ] as const) {
      const own = [...uses].filter(([, use]) => use.owner === owner).map(([code]) => code);
      const actions = own.map((code) => keys[side][code]).filter(Boolean);
      expect(actions).toEqual(expect.arrayContaining(['forward', 'grip', 'slow', 'pose:carry']));
      expect(new Set(actions).size, 'one key for each action').toBe(actions.length);
    }
  }
});

test('on Hard the keys of the ready positions stay empty', () => {
  const { uses, labels } = zonesOf('arrows', {
    friend: { ...friendOn(DEFAULT_SETTINGS, 'right'), robotId: treeLifter!.id, level: 'hard' },
  });
  expect(uses.get('Digit7')).toBeUndefined();
  expect(uses.get('BracketRight')).toMatchObject({ owner: 'red', caption: 'Lift' });
  expect(labels.map(({ owner }) => owner)).toEqual(['blue', 'blue', 'blue']);
});

test('in a crew only the driver has the wheels, on whichever side', () => {
  for (const driver of SIDES) {
    const { uses } = zonesOf('arrows', { crew: true, driver, robotId: classBot!.id });
    const keys = crewKeys(keySet('arrows'), driver);
    for (const side of SIDES) {
      const owner = side === driver ? 'driver' : 'operator';
      const own = Object.entries(keys[side]).filter(([code]) => uses.get(code)?.owner === owner);
      const actions = own.map(([, action]) => action);
      expect(actions.includes('forward')).toBe(side === driver);
      expect(actions.includes('grip')).toBe(side !== driver);
    }
  }
});
