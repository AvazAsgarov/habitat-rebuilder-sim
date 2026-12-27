import { expect, test } from 'vitest';
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import type { LabMatch, LabView, PlanRun } from '../../modes/lab';
import { chartScale, curvesOf, lastSecond } from './plan-curves';

const match = (
  plan: BuildingPlan,
  seed: number,
  isOver: boolean,
  ...totals: number[]
): LabMatch => {
  const seconds = totals.map((total) => ({ total, trees: 0, unfinished: 0, penalties: 0 }));
  const result = { score: { total: totals.at(-1) } };
  const run = { plan, seed, seconds, result } as unknown as PlanRun;
  return { plan, seed, seconds, run: isOver ? run : null };
};
const view = (isRunning: boolean, ...matches: LabMatch[]): LabView => ({
  ...{ matches, isRunning, hasFailed: false, watchable: [], coming: [] },
  choice: { robotId: 'tree-lifter', treeValue: 140 },
});
const [first, second, third] = BUILDING_PLANS as readonly [
  BuildingPlan,
  BuildingPlan,
  BuildingPlan,
];
const middles = (from: LabView, plan: BuildingPlan): number[] =>
  curvesOf(from)
    .get(plan)!
    .map(({ middle }) => middle);

test('while the bot plays, every match draws along', () => {
  const running = view(true, match(first, 1, false, 0, 10), match(second, 1, false, 0));
  expect(middles(running, first)).toEqual([0, 10]);
  expect(lastSecond(curvesOf(running))).toBeNull();
  const further = view(true, ...running.matches, match(third, 1, false, 0, 5));
  expect(lastSecond(curvesOf(further))).toBe(0);
});

test('a line is one match, and only the end of a match can bring another one', () => {
  const others = [second, third].flatMap((plan) => [1, 2].map((at) => match(plan, at, true, 0, 0)));
  const slow = match(first, 1, true, 5, 100);
  // At its first second this one is behind, at its last one ahead.
  const late = match(first, 2, false, 0, 300);
  expect(middles(view(true, slow, late, ...others), first)).toEqual([5, 100]);
  // With two matches it is the lower one, at every second.
  const done = view(false, slow, match(first, 2, true, 0, 300), ...others);
  expect(middles(done, first)).toEqual([5, 100]);
  expect(curvesOf(done).get(first)).toMatchObject([
    { low: 0, high: 5 },
    { low: 100, high: 300 },
  ]);
  // Before anything is over it is the match on the first field, however far the others are.
  const early = view(true, match(first, 2, false, 0, 9), match(first, 1, false, 4));
  expect(middles(early, first)).toEqual([4]);
});

test('afterwards only fields count that every plan has played', () => {
  const all = BUILDING_PLANS.map((plan) => match(plan, 1, true, 0, 10));
  const over = view(false, ...all, match(first, 2, true, 0, 900));
  expect(middles(over, first)).toEqual([0, 10]);
  expect(lastSecond(curvesOf(over))).toBe(1);
  expect(lastSecond(curvesOf(view(false, match(first, 1, true, 0, 10))))).toBeNull();
});

test('a stop before the first field is over leaves the chart as it was', () => {
  const matches = BUILDING_PLANS.map((plan) => match(plan, 1, false, 0, 10, 20));
  expect(curvesOf(view(false, ...matches))).toEqual(curvesOf(view(true, ...matches)));
});

test('a few lost points take little room, and the scale does not begin with them', () => {
  expect(chartScale([])).toEqual({ from: 0, to: 600, step: 100 });
  expect(chartScale([-5, 40])).toEqual({ from: -50, to: 600, step: 100 });
  expect(chartScale([-120, 1130])).toEqual({ from: -150, to: 1200, step: 200 });
});
