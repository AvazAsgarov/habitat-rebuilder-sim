import { expect, test } from 'vitest';
import { KEY_SETS, keySet, SIDES, type KeySet } from '../../control';
import type { Pace } from '../../control/types';
import type { SessionStatus } from '../../modes/types';
import { getRobot, ROBOTS } from '../../robots';
import type { Damage } from '../../sim/types';
import { BUMPER } from '../../spec/field';
import { aiming } from './aiming';
import { damageNow, pullNow } from './damage';
import { firstOf, hintsNow, NO_HINT, treeHint, warningNow } from './hints';
import { ALONE, crewSigns, friendSigns, inWords, type KeySigns } from './key-names';
import { coneHint, containerHint, fallenHint, handHint, holdHint } from './warnings';

const status = (robot: object, more: object = {}) =>
  ({
    phase: 'running',
    robot: {
      ...{ team: 'blue', rescueIn: null, isStuckOnBumper: false, wayFree: null, wayOffCone: null },
      ...{ isRescueAsked: false },
      ...robot,
    },
    ...more,
  }) as unknown as SessionStatus;
const DRIVING = { level: 'easy', pace: 'calm', remaining: 100, isRescueFree: false } as const;

test('what only the wheels can do is said to the driver, the rest to both', () => {
  for (const robot of [{ isStuckOnBumper: true }, { wayFree: 'back' }, { wayOffCone: 'back' }]) {
    expect(warningNow(status(robot), DRIVING, ALONE)).toMatchObject({ to: 'driver' });
  }
  const lowHand = status({ isHandAtBumper: true, isStuckOnBumper: true });
  expect(warningNow(lowHand, DRIVING, ALONE)).toMatchObject({ to: 'operator' });
  const inContainer = warningNow(status({ isHandInContainer: true }), DRIVING, ALONE);
  expect(inContainer).toMatchObject({ text: containerHint('easy'), to: 'operator' });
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

test('a robot that has fallen over hears of the rescue and of nothing else', () => {
  const everything = { isStuckOnBumper: true, isHandAtBumper: true, wayFree: 'back' };
  const fallen = status({ hasFallen: true, ...everything, wayOffCone: 'back' });
  const text = (signs: typeof ALONE): string => warningNow(fallen, DRIVING, signs).text;
  expect(warningNow(fallen, DRIVING, ALONE).to).toBe('driver');
  expect(text(ALONE)).toBe(fallenHint(DRIVING, false));
  // Two people hold the key, each their own, and in a crew it is the one of the driver.
  for (const set of KEY_SETS) {
    for (const side of SIDES) {
      const key = inWords(friendSigns(set, side).page('rescue'));
      expect(text(friendSigns(set, side))).toContain(`Hold ${key} to lift it up`);
      expect(text(crewSigns(set, side))).toContain(`Hold ${key} to lift it up`);
    }
  }
  const drill = status({ hasFallen: true }, { drill: { task: '' } });
  expect(warningNow(drill, DRIVING, ALONE).text).toBe(fallenHint(DRIVING, true));
  const lifted = status({ hasFallen: true, rescueIn: 2.2 });
  expect(warningNow(lifted, DRIVING, ALONE).text).toContain('drives again in 3');
});

test('a key for a rescue that is not held for long enough says so at once, with the price', () => {
  const asked = status({ isRescueAsked: true, isStuckOnBumper: true });
  expect(warningNow(asked, DRIVING, ALONE).text).toBe('Hold for a rescue, \u221250');
  const free = { ...DRIVING, isRescueFree: true };
  expect(warningNow(asked, free, ALONE).text).toBe('Hold for a rescue, free here');
  const onCone = status({ wayOffCone: 'back' });
  expect(warningNow(onCone, DRIVING, ALONE).text).toContain('Press T (\u221250).');
  expect(warningNow(onCone, free, ALONE).text).toContain('Press T (free here).');
});

/** `ahead`: metres from the hand to the middle of the bumper. */
const withTree = (ahead: number, carrying = 3) =>
  status({ carrying, toolPoint: [-1, 0.2, BUMPER.centerZ + ahead] });
const tree = (robotId: string, now: SessionStatus, pace: Pace = 'full', signs = ALONE) =>
  treeHint(now, getRobot(robotId), { pace }, signs);

test('whoever carries a whole tree with Tree Lifter hears of the slow key until it is over', () => {
  expect(tree('tree-lifter', withTree(1))).toEqual({
    text: 'Hold Shift over the bumper, or the tree can fall out.',
    keys: [],
    to: 'driver',
  });
  // The hand is over, but the back wheels still climb.
  expect(tree('tree-lifter', withTree(-0.4)).text).not.toBe('');
  expect(tree('tree-lifter', withTree(-0.7)).text).toBe('');
  expect(tree('tree-lifter', withTree(1, 2)).text).toBe('');
  expect(tree('tree-lifter', withTree(1), 'calm').text).toBe('');
  expect(tree('roller-tube', withTree(1)).text).toBe('');
});

test('what is wrong comes before the tree, and the pull to a side comes last', () => {
  const both = { carrying: 3, toolPoint: [-1, 0.2, BUMPER.centerZ + 1], isRescueFree: true };
  const damage = { blue: { broken: ['left-front-chain'], hitAgo: 60 } };
  const now = (robot: object, more: object = {}) =>
    hintsNow(
      status({ ...both, ...robot }, { remaining: 100, damage, ...more }),
      getRobot('tree-lifter'),
      { level: 'easy', pace: 'full' },
      ALONE,
    );
  const { warning, tree: onBumper, pull } = now({ isStuckOnBumper: true });
  for (const hint of [warning, onBumper, pull]) expect(hint.text).not.toBe('');
  expect(firstOf(warning, onBumper, pull)).toBe(warning);
  expect(firstOf(now({}).warning, onBumper, pull)).toBe(onBumper);
  expect(firstOf(NO_HINT, NO_HINT)).toBe(NO_HINT);

  // At its own start a rescue is free, but in a drill it ends the run.
  const asked = { isRescueAsked: true };
  expect(now(asked).warning.text).toContain('free here');
  expect(now(asked, { drill: {} }).warning.text).not.toContain('free here');
});

/** Every sentence during a match, or about it, that names a key. */
function sentences(signs: KeySigns): string[] {
  const damage = (...broken: Damage['broken']): Damage =>
    ({ broken, hitAgo: 1, hardHits: 1, worn: [] }) as unknown as Damage;
  const ways = ['forward', 'back'] as const;
  return [
    damageNow(damage('hand'), DRIVING, signs),
    damageNow(damage('left-front-chain'), DRIVING, signs),
    pullNow(damage('left-front-chain'), { ...DRIVING, pace: 'full' }, signs),
    ...ways.flatMap((way) => [coneHint(way, false, signs), holdHint(way, signs)]),
    fallenHint(DRIVING, false, signs),
    handHint('hard', signs),
    handHint('easy', signs),
    containerHint('hard', signs),
    containerHint('easy', signs),
    tree('tree-lifter', withTree(1), 'full', signs).text,
    ...ROBOTS.map((robot) => aiming(robot, 'hard', signs).intro),
  ];
}
/** Nothing but arrows for the page: whichever key is chosen one day, the sentences stay right. */
const [arrows, letters] = KEY_SETS as readonly KeySet[] as [KeySet, KeySet];
const onArrows: KeySet = {
  ...letters,
  page: { ...letters.page, right: { camera: 'ArrowLeft', rescue: 'ArrowRight' } },
};

test('a sentence calls an arrow key an arrow: "right" alone is a direction', () => {
  const bare = /\b(press|hold|with|repair:) (up|down|left|right)\b/i;
  expect('Press right to repair it').toMatch(bare);
  for (const set of [arrows, letters, onArrows]) {
    for (const side of SIDES) {
      for (const signs of [friendSigns(set, side), crewSigns(set, side)]) {
        for (const text of sentences(signs)) {
          expect(text).toMatch(/\b(hold|with) /i);
          expect(text).not.toMatch(bare);
        }
      }
    }
  }
  expect(sentences(friendSigns(onArrows, 'right'))[0]).toContain('Hold the right arrow to repair');
  expect(sentences(crewSigns(arrows, 'left')).at(-1)).toContain('Hold the down arrow first');
});
