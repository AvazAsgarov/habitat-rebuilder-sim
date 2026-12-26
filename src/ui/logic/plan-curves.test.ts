import { expect, test } from 'vitest';
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import type { LabMatch, LabView } from '../../modes/lab';
import { chartScale, curvesOf, lastSecond } from './plan-curves';

const match = (
  plan: BuildingPlan,
  seed: number,
  isOver: boolean,
  ...totals: number[]
): LabMatch => {
  const seconds = totals.map((total) => ({ total, trees: 0, unfinished: 0, penalties: 0 }));
  return { plan, seed, seconds, run: isOver ? ({ plan, seed, seconds } as never) : null };
};
const view = (isRunning: boolean, ...matches: LabMatch[]): LabView => ({
  ...{ matches, isRunning, hasFailed: false, watchable: [] },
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
