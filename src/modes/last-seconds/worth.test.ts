import { describe, expect, test } from 'vitest';
import { starsFor } from '../drill';
import { getMode } from '../list';
import type { Choice, Situation } from './situation';
import { SITUATIONS } from './situations';
import { explain, surely, targetsOf, worthOf } from './worth';

const HOW = { robotId: 'class-bot-plus', pace: 'calm' } as const;
const choice = (id: string, points: number, plan: Choice['plan'] = []): Choice => ({
  ...{ id, title: id, plan, points },
});
const situation = (...choices: [Choice, Choice, ...Choice[]]): Situation => ({
  ...{ id: 'x', title: 'x', why: 'Because.', choices },
  scene: { loose: [], stacks: [], robot: { at: [1, 0], turned: 0 } },
});

test('a choice is worth what three of four runs reach', () => {
  expect(surely([100, 100, 100, 0])).toBe(100);
  expect(surely([100, 100, 0, 0])).toBe(0);
  expect(surely([80])).toBe(80);
  // A run that did not count is the worst of all.
  expect(surely([null, null, 50, 50])).toBe(-Infinity);
});

describe('the stars', () => {
  test('are for the best choice, for the second best, and for anything won', () => {
    expect(targetsOf(situation(choice('a', 100), choice('b', 30)), HOW)).toEqual([1, 30, 100]);
    expect(targetsOf(situation(choice('a', 30), choice('b', 0)), HOW)).toEqual([1, 1, 30]);
  });

  test('where nothing is to be won, are for not making it worse', () => {
    const quiet = situation(choice('a', 0), choice('b', -20), choice('c', -300));
    expect(targetsOf(quiet, HOW)).toEqual([-299, -20, 0]);
  });

  test('doing nothing earns three only where it is right', () => {
    const { drill } = getMode('last-seconds');
    const stars = SITUATIONS.map((_, i) => starsFor(drill!, { ...HOW, seed: i + 1 }, 0));
    expect(stars).toEqual(SITUATIONS.map(({ id }) => (id === 'hands-off' ? 3 : 0)));
  });
});

test('a tree is worth 50 less when the player counts 90 for it', () => {
  const cone = choice('cone', 100, [{ put: 'cone', at: { container: 1, outwards: 0 }, on: 2 }]);
  const block = choice('block', 30, [{ put: 'block', at: { container: 1, outwards: 0 }, on: 1 }]);
  const two = situation(cone, block);
  expect(worthOf(two, cone, { ...HOW, treeValue: 90 })).toBe(50);
  expect(worthOf(two, block, { ...HOW, treeValue: 90 })).toBe(30);
  // Without the cone nothing is taken away, and two trees lose it twice.
  expect(worthOf(two, { ...cone, points: 0 }, { ...HOW, treeValue: 90 })).toBe(0);
  const both = { ...cone, plan: [...cone.plan, ...cone.plan] };
  expect(worthOf(two, { ...both, points: 200 }, { ...HOW, treeValue: 90 })).toBe(100);
  expect(worthOf(two, { ...both, points: 100 }, { ...HOW, treeValue: 90 })).toBe(50);
});

describe('the explanation', () => {
  const titles = (one: Situation) => explain(one, HOW).choices.map(({ title }) => title);

  test('lists every choice from the best to the worst, and doing nothing among them', () => {
    expect(titles(situation(choice('a', 50), choice('b', -20), choice('c', 30)))).toEqual([
      'a',
      'c',
      'Leave everything as it is',
      'b',
    ]);
  });

  test('says doing nothing only once when it is the best', () => {
    expect(titles(situation(choice('hold', 0), choice('b', -20)))).toEqual(['hold', 'b']);
  });
});
