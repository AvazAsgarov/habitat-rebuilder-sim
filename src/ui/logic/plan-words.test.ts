import { describe, expect, test } from 'vitest';
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import type { CurvePoint, PlanRun, Standing, Summary, Verdict } from '../../modes/lab';
import { getRobot, ROBOTS } from '../../robots';
import { earlyWords, planNote, planOrder, verdictWords, whyWords } from './plan-words';

const standing = (
  plan: BuildingPlan,
  middle: number,
  beaten: number,
  clear: boolean,
  level = 0,
): Standing => ({
  ...{ plan, middle, beaten, level },
  isClearlyBeaten: clear,
});
const verdict = (others: Standing[], change: Partial<Verdict> = {}): Verdict => ({
  ...{ matches: 8, isEnough: true, best: standing('tree-by-tree', 985, 0, false), others },
  ...change,
});

test('a plan that beats both others wins, and the page says by how much', () => {
  const others = [standing('nearest-first', 640, 8, true), standing('blocks-first', 575, 8, true)];
  expect(verdictWords(verdict(others))).toEqual({
    title: 'Tree by tree earns the most here',
    detail: 'About 350 points more than nearest piece first, ahead in 8 of 8 matches.',
  });
});

test('when the ranges overlap, nobody can tell', () => {
  const close = standing('blocks-first', 975, 5, false);
  expect(verdictWords(verdict([close, standing('nearest-first', 960, 5, false)]))).toEqual({
    title: 'Nobody can tell which plan is better here',
    detail: 'Tree by tree won 5 of 8 matches against blocks first. That can be luck.',
  });
  expect(verdictWords(verdict([close, standing('nearest-first', 640, 8, true)]))).toEqual({
    title: 'Tree by tree or blocks first: nobody can tell',
    detail:
      'Tree by tree won 5 of 8 matches against blocks first. That can be luck. ' +
      'Nearest piece first has about 350 points less.',
  });
});

test('whoever won only 2 of 8 matches hears how many ended level', () => {
  const others = [
    standing('blocks-first', 985, 2, false, 5),
    standing('nearest-first', 960, 5, false, 2),
  ];
  expect(verdictWords(verdict(others)).detail).toBe(
    'Tree by tree won 2 of 8 matches against blocks first, and 5 ended level. That can be luck.',
  );
});

test('a tie is a tie', () => {
  const others = [
    standing('blocks-first', 985, 3, false),
    standing('nearest-first', 985, 2, false),
  ];
  expect(verdictWords(verdict(others))).toEqual({
    title: 'All three plans earn the same here',
    detail: 'The match in the middle has 985 points with each of them.',
  });
});

test('a few matches prove nothing, but they say who is ahead', () => {
  const early = (matches: number, ...others: Standing[]): string[] =>
    Object.values(verdictWords(verdict(others, { matches, isEnough: false })));
  const third = standing('nearest-first', 640, 3, false);
  expect(early(3, standing('blocks-first', 855, 3, false), third)).toEqual([
    'Tree by tree is ahead so far',
    'It won 3 of 3 matches: about 130 points more than blocks first. ' +
      'So few matches can still be luck.',
  ]);
  // Two plans that win in turns: neither is ahead.
  expect(early(3, standing('blocks-first', 855, 2, false), third)).toEqual([
    'Nobody can tell so far',
    'So few matches can still be luck.',
  ]);
  const only = standing('nearest-first', 640, 1, false);
  expect(early(1, standing('blocks-first', 855, 1, false), only)[1]).toBe(
    'It won the only match: about 130 points more than blocks first. One match proves little.',
  );
  // Enough matches, but more of them are on their way.
  const others = [standing('blocks-first', 855, 7, true), standing('nearest-first', 640, 7, true)];
  expect(verdictWords(verdict(others, { matches: 7 }), true)).toEqual({
    title: 'Tree by tree is ahead so far',
    detail: 'It won 7 of 7 matches: about 130 points more than blocks first. The bot plays on.',
  });
  const level = [standing('blocks-first', 985, 1, false), standing('nearest-first', 985, 0, false)];
  expect(early(3, ...level)[0]).toBe('All three plans are level so far');
});

const summary = (change: Partial<Summary>): Summary => ({
  ...{ trees: 7, unfinished: 0, penalties: 0, worstRule: null },
  ...change,
});

test('the reason is what made most of the points', () => {
  const best = { plan: 'tree-by-tree', summary: summary({ trees: 7.12 }) } as const;
  const why = (change: Partial<Summary>): string | null =>
    whyWords(best, { plan: 'blocks-first', summary: summary(change) }, 140);
  expect(why({ trees: 4.5, unfinished: 2, penalties: -10, worstRule: 'P-LOOSE' })).toBe(
    'Tree by tree finished a tree every 25 seconds, 7.1 in a match. Blocks first: 4.5.',
  );
  expect(why({ trees: 7.1, unfinished: 2 })).toBe(
    'Blocks first left 2 stacks without a cone in a match.',
  );
  expect(why({ trees: 7.1, penalties: -62.5, worstRule: 'P-LOOSE' })).toBe(
    'Blocks first lost 63 points to penalties in a match, most for: loose piece.',
  );
  // It is ahead for no reason that these numbers know.
  expect(why({ trees: 7.12 })).toBeNull();
});

const curve = (...middles: number[]): CurvePoint[] =>
  middles.map((middle) => ({
    ...{ low: middle, middle, high: middle },
    ...{ trees: 0, unfinished: 0, penalties: 0 },
  }));

describe('the second in which two plans were farthest apart', () => {
  const TREES = [0, 140, 280, 420];
  /** On each field one match with each plan. The first field has the two in the middle. */
  const words = (...blocks: number[][]): string | null => {
    const run = (plan: BuildingPlan, seed: number, totals: number[]) =>
      ({ plan, seed, seconds: totals.map((total) => ({ total })) }) as unknown as PlanRun;
    const curves = new Map([
      ['tree-by-tree', curve(...TREES)],
      ['blocks-first', curve(...blocks[0]!)],
    ] as const);
    const runs = blocks.flatMap((totals, seed) => [
      run('tree-by-tree', seed, TREES),
      run('blocks-first', seed, totals),
    ]);
    return earlyWords(curves, runs);
  };
  const LATE = [0, 60, 100, 420];

  test('is named when the plan was ahead there on enough fields', () => {
    const said = 'After 0:02 tree by tree had 280 points, blocks first 100.';
    expect(words(...Array<number[]>(6).fill(LATE))).toBe(said);
    // As far apart at the end as ever: the verdict has said it already.
    expect(words(...Array<number[]>(6).fill([0, 60, 100, 240]))).toBeNull();
  });

  test('is not named when that can be luck', () => {
    expect(words(...Array<number[]>(5).fill(LATE))).toBeNull();
    const other = [0, 60, 290, 420];
    expect(words(...Array<number[]>(5).fill(LATE), other)).toBeNull();
  });
});

test('a robot that cannot set a cone on two blocks does something else with "Blocks first"', () => {
  expect(planNote('blocks-first', getRobot('class-bot-plus'))).toBe('All blocks, then the cones.');
  expect(planNote('blocks-first', getRobot('tree-lifter'))).toBe('A block in every place first.');
  // Its cone always comes right after the second block of the same tree.
  for (const [, second, cone] of planOrder('blocks-first', getRobot('tree-lifter'))) {
    expect(cone).toBe(second + 1);
  }
});

test('every order sets nine pieces, one after the other and each on the one below', () => {
  for (const { id } of ROBOTS) {
    for (const plan of BUILDING_PLANS) {
      const trees = planOrder(plan, getRobot(id));
      expect(trees.flat().sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (const tree of trees) expect([...tree].sort()).toEqual(tree);
    }
  }
});
