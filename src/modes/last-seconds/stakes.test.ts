import { expect, test } from 'vitest';
import { Referee } from '../../rules';
import { scene, type Scene } from '../../rules/testing/scene';
import { pieceHeight, pieceRadius } from '../../spec/pieces';
import { stakesOf } from './stakes';

const stakes = (built: Scene, treeValue: 140 | 90 = 140) =>
  stakesOf(new Referee({ treeValue }).score(built.state(), 'blue'), treeValue);
const pointsOf = (built: Scene, treeValue?: 140 | 90): number[] =>
  stakes(built, treeValue).map(({ points }) => points);

const one = () => scene().robot('blue', 60, 110).block(0).inContainer('blue', 1);
const two = () => one().block(1).on(0);

test('a single block waits for the second one, and two blocks wait for the cone', () => {
  expect(pointsOf(one())).toEqual([30]);
  expect(pointsOf(two())).toEqual([100]);
  expect(pointsOf(two(), 90)).toEqual([50]);
  expect(pointsOf(two().cone(2).on(1))).toEqual([]);
});

test('every stack has a sign of its own, and it stands where the next piece goes', () => {
  const both = two().block(5).inContainer('blue', 2);
  expect(pointsOf(both).sort()).toEqual([100, 30]);
  const [sign] = stakes(two());
  expect(sign!.at[1]).toBeGreaterThan(both.piece(1).position[1]);
});

test('what costs points now says how much', () => {
  expect(pointsOf(one().block(5).onMat(20, 40))).toEqual(expect.arrayContaining([-50, 30]));
  expect(pointsOf(one().touch('piece:0', 'container:blue:1:wall'))).toContain(-20);
});

test('the sign of a loose piece stands right on it, also when a cone lies', () => {
  const standing = scene().robot('blue', 60, 110).cone(0).onMat(20, 40);
  const down = pieceRadius('cone') - pieceHeight('cone') / 2;
  const heightOf = (built: Scene): number => stakes(built)[0]!.at[1];
  expect(heightOf(standing)).toBeCloseTo(pieceHeight('cone'), 3);
  const lying = standing.tilt(0, Math.PI / 2).move(0, [0, down, 0]);
  expect(heightOf(lying)).toBeCloseTo(2 * pieceRadius('cone'), 3);
});
