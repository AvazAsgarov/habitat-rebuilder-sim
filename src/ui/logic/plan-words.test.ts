import { expect, test } from 'vitest';
import type { BuildingPlan } from '../../control/bot';
import type { CurvePoint, Standing, Summary, Verdict } from '../../modes/lab';
import { getRobot } from '../../robots';
import { earlyWords, planNote, verdictWords, whyWords } from './plan-words';

const standing = (
  plan: BuildingPlan,
  middle: number,
  beaten: number,
  clear: boolean,
): Standing => ({
  ...{ plan, middle, beaten },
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
    detail: 'About 350 points more than nearest piece first, and ahead in 8 of 8 matches.',
  });
});

test('when the ranges overlap, nobody can tell', () => {
  const close = standing('blocks-first', 975, 5, false);
  expect(verdictWords(verdict([close, standing('nearest-first', 960, 5, false)]))).toEqual({
    title: 'Nobody can tell which plan is better here',
    detail: 'Tree by tree was ahead of blocks first in 5 of 8 matches. That can be luck.',
  });
  expect(verdictWords(verdict([close, standing('nearest-first', 640, 8, true)]))).toEqual({
    title: 'Tree by tree or blocks first: nobody can tell',
    detail:
      'Tree by tree was ahead of blocks first in 5 of 8 matches. That can be luck. ' +
      'Nearest piece first is behind both: about 350 points less.',
  });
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
  expect(early(3, standing('blocks-first', 855, 2, false), third)[1]).toBe(
    'So few matches can still be luck.',
  );
  expect(early(1, standing('blocks-first', 855, 1, false), third)[1]).toBe(
    'It won the only match: about 130 points more than blocks first. One match proves little.',
  );
  const level = [standing('blocks-first', 985, 1, false), standing('nearest-first', 985, 0, false)];
  expect(early(3, ...level)[0]).toBe('All three plans are level so far');
});

const summary = (change: Partial<Summary>): Summary => ({
  ...{ trees: 7, unfinished: 0, penalties: 0, worstRule: null },
  ...change,
});

test('the reasons are what made most of the points, the largest first', () => {
  const best = { plan: 'tree-by-tree', summary: summary({ trees: 7.12 }) } as const;
  const why = (change: Partial<Summary>): string[] =>
    whyWords(best, { plan: 'blocks-first', summary: summary(change) }, 140);
  expect(why({ trees: 4.5, unfinished: 2, penalties: -10, worstRule: 'P-LOOSE' })).toEqual([
    'Tree by tree finished 7.1 trees in a match, one every 25 seconds. Blocks first finished 4.5.',
    'Blocks first left 2 stacks without a cone in a match.',
  ]);
  expect(why({ trees: 7.1, penalties: -62.5, worstRule: 'P-LOOSE' })).toEqual([
    'Blocks first lost 63 points to penalties in a match, most for: loose piece.',
  ]);
  // It is ahead for no reason that these numbers know.
  expect(why({ trees: 7.12 })).toEqual([]);
});

const curve = (...middles: number[]): CurvePoint[] =>
  middles.map((middle) => ({
    ...{ low: middle, middle, high: middle },
    ...{ trees: 0, unfinished: 0, penalties: 0 },
  }));

test('says what is lost when a match ends early', () => {
  const curves = (blocks: number[]) =>
    new Map([
      ['tree-by-tree', curve(0, 140, 280, 420)],
      ['blocks-first', curve(...blocks)],
    ] as const);
  expect(earlyWords(curves([0, 60, 100, 420]))).toBe(
    'If the match ended after 0:02, blocks first would have 100 points and tree by tree 280.',
  );
  // As far apart at the end as ever: the verdict has said it already.
  expect(earlyWords(curves([0, 60, 100, 240]))).toBeNull();
});

test('a robot that cannot set a cone on two blocks does something else with "Blocks first"', () => {
  expect(planNote('blocks-first', getRobot('class-bot-plus'))).toBe('All blocks, then the cones.');
  expect(planNote('blocks-first', getRobot('tree-lifter'))).toBe('A block in every place first.');
});
