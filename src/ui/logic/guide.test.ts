import { expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import { SKILLS, type Skill } from '../../progress';
import { getRobot } from '../../robots';
import { BUMPER } from '../../spec/field';
import { CALLS } from './crew-calls';
import { goalLine } from './goal';
import { createGuide, WHAT_NOW_SECONDS } from './guide';
import { ALONE, keyFor } from './key-names';
import { STEADY_MS } from './steady';
import { robotStatus, side } from './testing';

const BY = { pace: 'calm', signs: ALONE } as const;
/** Fast enough to lose a tree on the bumper. */
const FAST = { ...BY, pace: 'full' } as const;
const skill = (id: string): Skill => SKILLS.find((one) => one.id === id)!;
const [CROSS, BLOCK, TREE] = [skill('bumper'), skill('first-block'), skill('first-tree')];

const NURSERY = BUMPER.centerZ + 1.4;
const during = (robot: Partial<SessionStatus['robot']> = {}, more: object = {}) =>
  ({
    ...{ phase: 'running', elapsed: 20, remaining: 160, rewinds: 0 },
    robot: robotStatus({ toolPoint: [-0.6, 0.2, NURSERY], ...robot }),
    scores: { blue: side('blue', {}).score },
    ...more,
  }) as unknown as SessionStatus;

const guide = (change: Partial<Parameters<typeof createGuide>[0]> = {}) =>
  createGuide({
    ...{ robot: getRobot('tree-lifter'), level: 'easy', step: null, isCrew: false },
    ...change,
  });
const STUCK = { isStuckOnBumper: true };
/** Three pieces in a claw that can lose them on the bumper. */
const WHOLE_TREE = { carrying: 3, cones: 1 };

test('nothing to say without a step, and the next move with one', () => {
  expect(guide().lines(during(), BY, 0).shown.text).toBe('');
  const { shown, said } = guide({ step: CROSS }).lines(during(), BY, 0);
  expect(shown).toEqual(goalLine(CROSS, during(), 'easy'));
  expect(said).toEqual(shown);
});

test('a warning comes before the next move, and is not read out', () => {
  const { shown, said } = guide({ step: CROSS }).lines(during(STUCK), BY, 0);
  expect(shown.to).toBe('driver');
  expect(said).toBeNull();
});

test('after a warning the move of now shows, and not the one from before it', () => {
  const one = guide({ step: CROSS });
  const before = one.lines(during(), BY, 0).shown.text;
  const carrying = { carrying: 1 };
  one.lines(during({ ...carrying, ...STUCK }), BY, 1000);
  one.lines(during({ ...carrying, ...STUCK }), BY, 1000 + STEADY_MS);
  const after = one.lines(during(carrying), BY, 1010 + STEADY_MS).shown.text;
  expect(after).toBe(goalLine(CROSS, during(carrying), 'easy').text);
  expect(after).not.toBe(before);
});

test('a whole tree in the hand needs care on the bumper before anything else is planned', () => {
  const { shown } = guide({ step: BLOCK }).lines(during(WHOLE_TREE), FAST, 0);
  expect(shown.text).toContain('over the bumper, or the tree can fall out');
});

test('two people hear their call, unless one of them has something to do', () => {
  const crew = guide({ isCrew: true });
  expect(crew.lines(during(), BY, 0).shown.call).toBe(CALLS.stop);
  expect(crew.lines(during(STUCK), BY, 0).shown).toMatchObject({ to: 'driver' });
  expect(guide().lines(during(), BY, 0).shown.call).toBeUndefined();
  // Whoever plays on a harder level knows the calls.
  const experts = guide({ isCrew: true, level: 'medium' });
  expect(experts.lines(during(), BY, 0).shown.call).toBeUndefined();
});

test('the driver may leave as soon as the operator has it, and hears only then how to drive', () => {
  const crew = guide({ isCrew: true });
  crew.lines(during({ carrying: 2 }), FAST, 0);
  const has = during(WHOLE_TREE, { elapsed: 21 });
  expect(crew.lines(has, FAST, 0).shown.call).toBe(CALLS['got-it']);
  const later = during(WHOLE_TREE, { elapsed: 25 });
  expect(crew.lines(later, FAST, 0).shown.text).toContain('the tree can fall out');
});

test('the other robot is the last thing to speak about', () => {
  const rival = { rivalStandstill: 'stuck' };
  const { shown, said } = guide().lines(during({}, rival), BY, 0);
  expect(shown.text).toBe('The other robot is stuck.');
  expect(said).toEqual(shown);
  const { shown: move } = guide({ step: CROSS }).lines(during({}, rival), BY, 0);
  expect(move).toEqual(goalLine(CROSS, during(), 'easy'));
});

test('a robot that pulls to a side matters more than the other robot, but is only shown', () => {
  const lame = {
    rivalStandstill: 'stuck',
    damage: { blue: { broken: ['left-front-chain'], hitAgo: null } },
  };
  const { shown, said } = guide().lines(during({}, lame), FAST, 0);
  expect(shown.text).toMatch(/chain/);
  expect(said!.text).toBe('The other robot is stuck.');
});

test('the next step begins at once with its own first move', () => {
  const one = guide({ step: CROSS });
  one.lines(during(), BY, 0);
  const move = one.reachStep(TREE, during(), 1);
  expect(one.step).toBe(TREE);
  expect(move).toEqual(goalLine(TREE, during(), 'easy'));
  expect(one.lines(during(), BY, 2).shown).toEqual(move);
});

test('after the last step the player may play on, and reads so for a few seconds', () => {
  const one = guide({ step: CROSS });
  const at = (elapsed: number) => one.lines(during({}, { elapsed }), BY, 0);
  one.lines(during(), BY, 0);
  const now = one.reachStep(null, during({}, { elapsed: 100 }), 0);
  expect(now.text).toBe('Play on, or end the match:');
  expect(at(100 + WHAT_NOW_SECONDS - 0.1)).toEqual({ shown: now, said: null });
  expect(at(100 + WHAT_NOW_SECONDS).shown.text).toBe('');
});

test.each([
  ['before', 95, 95],
  ['after', 105, 100],
])('whoever goes back to a time %s the last step still reads it', (_, time, from) => {
  const one = guide({ step: CROSS });
  one.reachStep(null, during({}, { elapsed: 100 }), 0);
  one.goBackTo(time);
  const at = (elapsed: number) => one.lines(during({}, { elapsed }), BY, 0).shown.text;
  expect(at(from + WHAT_NOW_SECONDS - 0.1)).not.toBe('');
  expect(at(from + WHAT_NOW_SECONDS)).toBe('');
});

test('what going back has changed shows at once', () => {
  const one = guide({ step: CROSS });
  one.lines(during({ carrying: 1 }), BY, 0);
  one.goBackTo(10);
  expect(one.lines(during(), BY, 1).shown).toEqual(goalLine(CROSS, during(), 'easy'));
});

test('a drill says its own task with the keys for it, also behind a warning', () => {
  const drill = { task: 'Take the block:', keys: ['grip'] };
  const line = { text: drill.task, keys: [keyFor('grip')] };
  expect(guide().lines(during({}, { drill }), BY, 0)).toEqual({ shown: line, said: line });
  const { shown, said } = guide().lines(during(STUCK, { drill }), BY, 0);
  expect(shown).toMatchObject({ to: 'driver' });
  expect(said).toEqual(line);
});
