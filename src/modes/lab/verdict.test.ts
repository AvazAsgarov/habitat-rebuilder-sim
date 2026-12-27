import { expect, test } from 'vitest';
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import { curveOf, middleOf } from './curves';
import type { PlanRun, Second } from './run-plan';
import { chanceOf, verdictOn } from './verdict';

const second = (total: number): Second => ({ total, trees: 1, unfinished: 0, penalties: 0 });
const run = (plan: BuildingPlan, seed: number, total: number): PlanRun =>
  ({ plan, seed, seconds: [], result: { score: { total } } }) as unknown as PlanRun;
/** One match on each field with these results. */
const runs = (plan: BuildingPlan, ...totals: number[]): PlanRun[] =>
  totals.map((total, seed) => run(plan, seed, total));

test('the middle of several matches is always one of them', () => {
  expect(middleOf([5])).toBe(5);
  expect(middleOf([9, 1, 2])).toBe(2);
  expect(middleOf([20, 100, -3, 10])).toBe(10);
});

test('all numbers of a second belong to one match, so that they add up', () => {
  const block = { total: 10, trees: 0, unfinished: 1, penalties: 0 };
  const lost = { total: -40, trees: 0, unfinished: 1, penalties: -50 };
  const tree = { total: 90, trees: 1, unfinished: 0, penalties: -50 };
  const middle = (...matches: Second[]) => curveOf(matches.map((second) => [second]))[0];
  // Halfway between these two lie -15 points with penalties of -25, and no match can have that.
  expect(middle(block, lost)).toMatchObject({ middle: -40, unfinished: 1, penalties: -50 });
  expect(middle(tree, lost, block)).toMatchObject({ middle: 10, trees: 0, penalties: 0 });
  // Two matches with the same points: which one was over first must not matter.
  const poor = { total: 90, trees: 0, unfinished: 3, penalties: 0 };
  expect(middle(tree, poor)).toEqual(middle(poor, tree));
});

test('a curve goes as far as the longest match, and each second counts who is there', () => {
  const long = [0, 10, 40].map(second);
  const short = [0, 30].map(second);
  expect(curveOf([long, short])).toMatchObject([
    { low: 0, middle: 0, high: 0 },
    { low: 10, middle: 10, high: 30 },
    { low: 40, middle: 40, high: 40 },
  ]);
  expect(curveOf([])).toEqual([]);
});

test('with a coin, one of two plans wins six of six in one of 32 times', () => {
  expect(chanceOf(6, 6)).toBe(1 / 32);
  expect(chanceOf(7, 8)).toBe(9 / 128);
  expect(chanceOf(0, 8)).toBe(1);
});

test('a plan that wins on every field is clearly better, however far apart the fields are', () => {
  const verdict = verdictOn(
    [
      ...runs('tree-by-tree', 700, 100, 500, 300, 900, 500),
      ...runs('blocks-first', 690, 90, 490, 290, 890, 490),
      ...runs('nearest-first', 0, 0, 0, 0, 0, 0),
    ],
    BUILDING_PLANS,
  )!;
  expect(verdict).toMatchObject({ matches: 6, isEnough: true });
  expect(verdict.best).toMatchObject({ plan: 'tree-by-tree', middle: 500 });
  expect(verdict.others.map(({ plan }) => plan)).toEqual(['blocks-first', 'nearest-first']);
  expect(verdict.others.every((other) => other.beaten === 6 && other.isClearlyBeaten)).toBe(true);
});

test('when the plans win in turns, nobody can tell', () => {
  const { others } = verdictOn(
    [
      ...runs('tree-by-tree', 500, 100, 500, 100, 500, 510, 90, 500),
      ...runs('blocks-first', 400, 400, 400, 400, 400, 400, 400, 400),
      ...runs('nearest-first', 0, 0, 0, 0, 0, 0, 0, 0),
    ],
    BUILDING_PLANS,
  )!;
  expect(others[0]).toMatchObject({ plan: 'blocks-first', beaten: 5, isClearlyBeaten: false });
  expect(others[1]).toMatchObject({ plan: 'nearest-first', beaten: 8, isClearlyBeaten: true });
});

test('a match that ends level is a win for neither plan', () => {
  const { others } = verdictOn(
    [
      ...runs('tree-by-tree', 600, 600, 600, 570, 600, 600),
      ...runs('blocks-first', 600, 570, 600, 600, 560, 600),
      ...runs('nearest-first', 0, 0, 0, 0, 0, 0),
    ],
    BUILDING_PLANS,
  )!;
  expect(others[0]).toMatchObject({ plan: 'blocks-first', beaten: 2, level: 3 });
  expect(others[1]).toMatchObject({ plan: 'nearest-first', beaten: 6, level: 0 });
});

test('a few matches never prove anything', () => {
  const few = BUILDING_PLANS.flatMap((plan, i) =>
    runs(plan, ...[900, 800, 700, 600, 500].map((points) => points - i)),
  );
  const verdict = verdictOn(few, BUILDING_PLANS)!;
  expect(verdict.isEnough).toBe(false);
  expect(verdict.others.some(({ isClearlyBeaten }) => isClearlyBeaten)).toBe(false);
});

test('only fields on which every plan has played count', () => {
  const uneven = [
    ...runs('tree-by-tree', 500, 0, 0),
    ...runs('blocks-first', 400),
    ...runs('nearest-first', 300, 900),
  ];
  expect(verdictOn(uneven, BUILDING_PLANS)).toMatchObject({
    matches: 1,
    best: { plan: 'tree-by-tree', middle: 500 },
  });
  expect(verdictOn(runs('tree-by-tree', 500), BUILDING_PLANS)).toBeNull();
});
