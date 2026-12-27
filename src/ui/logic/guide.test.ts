import { expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import { SKILLS, type Skill } from '../../progress';
import { getRobot } from '../../robots';
import { BUMPER } from '../../spec/field';
import { CALLS } from './crew-calls';
import { goalLine, goalOf } from './goal';
import { createGuide, GOAL_SECONDS, WHAT_NOW_SECONDS } from './guide';
import { ALONE, keyFor } from './key-names';
import { STEADY_MS } from './steady';
import { robotStatus, side } from './testing';

const LIFTER = getRobot('tree-lifter');
const BY = { pace: 'calm', signs: ALONE } as const;
/** Fast enough to lose a tree on the bumper. */
const FAST = { ...BY, pace: 'full' } as const;
const skill = (id: string): Skill => SKILLS.find((one) => one.id === id)!;
const [CROSS, BLOCK, TREE] = [skill('bumper'), skill('first-block'), skill('first-tree')];

const NURSERY = BUMPER.centerZ + 1.4;
/** Between the bumper and the containers. */
const HOME = BUMPER.centerZ - 0.5;
const during = (robot: Partial<SessionStatus['robot']> = {}, more: object = {}) =>
  ({
    ...{ phase: 'running', elapsed: 20, remaining: 160, rewinds: 0 },
    robot: robotStatus({ toolPoint: [-0.6, 0.2, NURSERY], ...robot }),
    scores: { blue: side('blue', {}).score },
    ...more,
  }) as unknown as SessionStatus;

const newGuide = (change: Partial<Parameters<typeof createGuide>[0]> = {}) =>
  createGuide({
    ...{ robot: LIFTER, level: 'easy', step: null, isCrew: false },
    ...change,
  });
/** In a match that began with a countdown. There the player has read the goal. */
const guide = (change: Parameters<typeof newGuide>[0] = {}) => {
  const one = newGuide(change);
  one.lines(during({}, { phase: 'countdown', elapsed: 0 }), BY, 0);
  one.goBackTo(0);
  return one;
};
const STUCK = { isStuckOnBumper: true };
/** Three pieces in a claw that can lose them on the bumper. */
const WHOLE_TREE = { carrying: 3, cones: 1 };

test('nothing to say without a step, and the next move with one', () => {
  expect(guide().lines(during(), BY, 0).shown.text).toBe('');
  const { shown, said } = guide({ step: CROSS }).lines(during(), BY, 0);
  expect(shown).toEqual(goalLine(CROSS, during(), LIFTER, 'easy'));
  expect(said).toEqual(shown);
});

test('without a countdown the goal comes first, and then the first move', () => {
  const one = newGuide({ step: CROSS });
  const at = (elapsed: number) =>
    one.lines(during({}, { elapsed, remaining: null }), BY, elapsed * 1000).shown;
  const goal = goalOf(CROSS, 'blue');
  expect(goal!.text).toBe('Carry one piece over the yellow bumper.');
  expect(at(0)).toEqual(goal);
  expect(at(GOAL_SECONDS - 0.1)).toEqual(goal);
  at(GOAL_SECONDS);
  expect(at(GOAL_SECONDS + STEADY_MS / 1000)).toEqual(goalLine(CROSS, during(), LIFTER, 'easy'));
});

test('a countdown is time enough to read the goal', () => {
  const one = newGuide({ step: TREE });
  const before = during({}, { phase: 'countdown', elapsed: 0 });
  expect(one.lines(before, BY, 0).shown).toEqual(goalOf(TREE, 'blue'));
  one.lines(during({}, { elapsed: 0.1 }), BY, 3000);
  const { shown } = one.lines(during({}, { elapsed: 0.4 }), BY, 3000 + STEADY_MS);
  expect(shown).toEqual(goalLine(TREE, during(), LIFTER, 'easy'));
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
  expect(after).toBe(goalLine(CROSS, during(carrying), LIFTER, 'easy').text);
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
  expect(move).toEqual(goalLine(CROSS, during(), LIFTER, 'easy'));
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

test('the next step begins at once with its goal, and goes on with its first move', () => {
  const one = guide({ step: CROSS });
  one.lines(during(), BY, 0);
  const goal = one.reachStep(TREE, during(), 1);
  expect(one.step).toBe(TREE);
  expect(goal).toEqual(goalOf(TREE, 'blue'));
  expect(one.lines(during(), BY, 2).shown).toEqual(goal);
  const later = during({}, { elapsed: 20 + GOAL_SECONDS });
  one.lines(later, BY, 5000);
  const { shown } = one.lines(later, BY, 5000 + STEADY_MS);
  expect(shown).toEqual(goalLine(TREE, during(), LIFTER, 'easy'));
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
  expect(one.lines(during(), BY, 1).shown).toEqual(goalLine(CROSS, during(), LIFTER, 'easy'));
});

test('whoever goes back has read the goal, and sees the next move', () => {
  const one = guide({ step: CROSS });
  one.reachStep(BLOCK, during({}, { elapsed: 50 }), 0);
  one.goBackTo(20);
  const { shown } = one.lines(during({}, { elapsed: 20 }), BY, 0);
  expect(shown).toEqual(goalLine(BLOCK, during(), LIFTER, 'easy'));
  // Whatever comes next is new again.
  expect(one.reachStep(TREE, during({}, { elapsed: 60 }), 1)).toEqual(goalOf(TREE, 'blue'));
});

test('a piece that has fallen over is named until the hand has missed it, and the tree goes on', () => {
  const one = guide({ step: TREE });
  let now = 20;
  const lineWith = (robot: Partial<SessionStatus['robot']>, isUpright = false): string => {
    const building = { blocks: 1, ready: 0, strays: [{ kind: 'block', isUpright }] } as const;
    const across = { toolPoint: [-1, 0.01, HOME] as const, building, ...robot };
    let text = '';
    // Long enough for every line to become steady, and for the words about a miss to go.
    for (const end = now + 4; now < end; now += 0.1) {
      text = one.lines(during(across, { elapsed: now }), BY, now * 1000).shown.text;
    }
    return text;
  };
  const FALLEN = 'A loose block costs 50. Take it back with you:';
  expect(lineWith({})).toBe(FALLEN);
  expect(lineWith({ gripClosed: true, isHandShut: true })).toMatch(/^Open the hand/);
  const up = { toolPoint: [-1, 0.2, HOME] } as const;
  expect(lineWith(up)).toBe('Go back for a cone:');
  // It lies flat again, and then every hand can take it.
  expect(lineWith(up, true)).toBe('Take the loose block on your side:');
  expect(lineWith(up)).toBe(FALLEN);
});

test('a drill says its own task with the keys for it, also behind a warning', () => {
  const drill = { task: 'Take the block:', keys: ['grip'] };
  const line = { text: drill.task, keys: [keyFor('grip')] };
  expect(guide().lines(during({}, { drill }), BY, 0)).toEqual({ shown: line, said: line });
  const { shown, said } = guide().lines(during(STUCK, { drill }), BY, 0);
  expect(shown).toMatchObject({ to: 'driver' });
  expect(said).toEqual(line);
});
