import { expect, test } from 'vitest';
import { keySet } from '../../control';
import type { SessionStatus } from '../../modes/types';
import { warningNow } from './hints';
import { ALONE, crewSigns, friendSigns, inWords } from './key-names';

const status = (robot: object, more: object = {}) =>
  ({
    phase: 'running',
    robot: {
      ...{ team: 'blue', rescueIn: null, isStuckOnBumper: false, wayFree: null, wayOffCone: null },
      ...robot,
    },
    ...more,
  }) as unknown as SessionStatus;
const DRIVING = { level: 'easy', pace: 'calm', remaining: 100 } as const;

test('what only the wheels can do is said to the driver, the rest to both', () => {
  for (const robot of [{ isStuckOnBumper: true }, { wayFree: 'back' }, { wayOffCone: 'back' }]) {
    expect(warningNow(status(robot), DRIVING, ALONE)).toMatchObject({ to: 'driver' });
  }
  const lowHand = status({ isHandAtBumper: true, isStuckOnBumper: true });
  expect(warningNow(lowHand, DRIVING, ALONE)).toMatchObject({ to: 'operator' });
  const rescue = warningNow(status({ rescueIn: 2.2, isStuckOnBumper: true }), DRIVING, ALONE);
  expect(rescue).toEqual({ text: 'Rescue: your robot drives again in 3', keys: [] });
  expect(warningNow(status({}), DRIVING, ALONE).text).toBe('');
});

test('a warning names the keys of whoever reads it', () => {
  const stuck = status({ wayFree: 'back' });
  const text = (signs: typeof ALONE): string => warningNow(stuck, DRIVING, signs).text;
  const arrows = keySet('arrows');
  expect(text(friendSigns(arrows, 'left'))).toContain('with S.');
  expect(text(friendSigns(arrows, 'right'))).toContain('with the down arrow.');
  expect(text(friendSigns(keySet('letters'), 'right'))).toContain('with K.');
  expect(text(crewSigns(arrows, 'left'))).toContain('with S.');
  const lowHand = (signs: typeof ALONE): string =>
    warningNow(status({ isHandAtBumper: true }), { ...DRIVING, level: 'hard' }, signs).text;
  expect(lowHand(ALONE)).toContain('with E.');
  for (const signs of [friendSigns(arrows, 'right'), crewSigns(arrows, 'left')]) {
    expect(lowHand(signs)).toContain(`with ${inWords(signs.of('arm-up'))}.`);
    expect(lowHand(signs)).not.toBe(lowHand(ALONE));
  }
});
