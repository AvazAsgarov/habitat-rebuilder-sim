import { expect, test } from 'vitest';
import { Referee } from '../../rules';
import { scene } from '../../rules/testing/scene';
import { NO_TREES, treesOf } from './trees';

const LEFT = -0.06;
const RIGHT = 0.06;

test('every stack is drawn in its container, on its side, as high as it is', () => {
  const field = scene()
    .tree([1, 2, 3], 'blue', 0, RIGHT)
    .block(4)
    .inContainer('blue', 0, LEFT)
    .tree([5, 6, 7], 'red', 3, LEFT)
    .block(8)
    .inContainer('blue', 2, RIGHT)
    .block(9)
    .on(8);
  for (const treeValue of [140, 90] as const) {
    const referee = new Referee({ treeValue });
    const drawn = (team: 'blue' | 'red') => treesOf(referee.score(field.state(), team));
    expect(drawn('blue')).toEqual([
      [1, 3],
      [0, 0],
      [0, 2],
      [0, 0],
    ]);
    expect(drawn('red')).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
      [3, 0],
    ]);
  }
});

test('an empty side has eight free places, whatever lies around', () => {
  const field = scene().block(1).inContainer('blue', 1).tilt(1, 40);
  const score = new Referee({ treeValue: 140 }).score(field.state(), 'blue');
  expect(treesOf(score)).toEqual(NO_TREES);
});
