import { expect, test } from 'vitest';
import { scene, type Scene } from '../rules/testing/scene';
import type { TreeValue } from '../spec/rules';
import { outcomeOf, type Outcome } from './index';
import { makeResult } from './result';
import { Scoreboard } from './scoreboard';
import type { SessionOptions } from './types';

const OPTIONS: SessionOptions = {
  modeId: 'bot-match',
  robotId: 'class-bot-plus',
  level: 'easy',
  treeValue: 140,
  team: 'blue',
  seed: 1,
  opponent: { robotId: 'tree-lifter', skill: 'rookie' },
};

const start = () => scene().robot('blue', 12, 129).robot('red', 129, 129);

/** The outcome of a match that ends like this, after a second in which the robots stood as given. */
function outcome(end: Scene, during = end, change: Partial<SessionOptions> = {}): Outcome | null {
  const options = { ...OPTIONS, ...change };
  const board = new Scoreboard(start().state(), options.treeValue);
  for (let tick = 1; tick <= 120; tick++) board.watch({ ...during.state(tick / 120), tick });
  board.settle(end.state(1), 1, true);
  return outcomeOf(makeResult(options, 1, board));
}

/** The gaps of a match added up again, seen from blue. */
const sumFor = ({ reasons }: Outcome): number =>
  reasons.reduce((sum, { favours, gap }) => sum + (favours === 'blue' ? gap : -gap), 0);

test('the opponent built more trees', () => {
  const end = start()
    .tree([1, 2, 3], 'blue', 0)
    .tree([4, 5, 6], 'red', 0)
    .tree([7, 8, 9], 'red', 1);
  expect(outcome(end)).toEqual({
    winner: 'red',
    margin: 140,
    reasons: [
      {
        cause: 'trees',
        count: { blue: 1, red: 2 },
        points: { blue: 140, red: 280 },
        favours: 'red',
        gap: 140,
      },
    ],
  });
});

test('loose pieces lost it, although the own side has more blocks', () => {
  const end = start()
    .tree([1, 2, 3], 'blue', 0)
    .tree([4, 5, 6], 'red', 0)
    .block(7)
    .inContainer('blue', 1)
    .block(8)
    .onMat(10, 50)
    .block(9)
    .onMat(20, 50);
  const { winner, margin, reasons } = outcome(end)!;
  expect([winner, margin]).toEqual(['red', 90]);
  expect(reasons).toMatchObject([
    { cause: 'P-LOOSE', favours: 'red', gap: 100, count: { blue: 2, red: 0 } },
    { cause: 'blocks', favours: 'blue', gap: 10, count: { blue: 1, red: 0 } },
  ]);
});

test('a penalty during play counts for the team that got it', () => {
  const across = scene().robot('blue', 12, 129).robot('red', 60, 50);
  const { winner, reasons } = outcome(start(), across)!;
  expect(winner).toBe('blue');
  expect(reasons).toMatchObject([{ cause: 'P-CROSS', points: { blue: 0, red: -50 }, gap: 50 }]);
});

test('a draw has no winner, but it can have reasons', () => {
  expect(outcome(start())).toEqual({ winner: null, margin: 0, reasons: [] });
  const even = start()
    .block(1)
    .inContainer('blue', 0)
    .block(2)
    .on(1)
    .block(3)
    .inContainer('red', 0);
  for (const [i, spot] of [1, 2, 3].entries()) even.block(4 + i).inContainer('red', spot);
  expect(outcome(even)).toEqual({ winner: null, margin: 0, reasons: [] });
  const uneven = start().tree([1, 2, 3], 'blue', 0).block(4).onMat(10, 50).block(5).onMat(20, 50);
  uneven.block(6).inContainer('red', 0).block(7).on(6);
  const { winner, margin, reasons } = outcome(uneven)!;
  expect([winner, margin]).toEqual([null, 0]);
  expect(reasons.map(({ cause, favours }) => [cause, favours])).toEqual([
    ['trees', 'blue'],
    ['P-LOOSE', 'red'],
    ['blocks', 'red'],
  ]);
});

test.each([140, 90] as const)('with a tree value of %i all gaps add up', (treeValue: TreeValue) => {
  const end = start()
    .tree([1, 2, 3], 'blue', 0)
    .touch('piece:1', 'container:blue:0:wall')
    .tree([4, 5, 6], 'red', 0)
    .tree([10, 11, 12], 'red', 2)
    .block(7)
    .inContainer('blue', 1)
    .block(8)
    .on(7)
    .block(9)
    .onMat(130, 50);
  const result = outcome(end, end, { treeValue })!;
  expect(sumFor(result)).toBe(result.winner === 'blue' ? result.margin : -result.margin);
  expect(result.reasons[0]).toMatchObject({ cause: 'trees', gap: treeValue });
});

test('it does not matter which team the player has', () => {
  const end = start().tree([1, 2, 3], 'blue', 0);
  expect(outcome(end, end, { team: 'red' })).toEqual(outcome(end));
  expect(outcome(end, end, { team: 'red' })!.winner).toBe('blue');
});

test('a match without an opponent has no outcome', () => {
  expect(outcome(start(), start(), { opponent: undefined })).toBeNull();
});
