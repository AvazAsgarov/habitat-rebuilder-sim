import { expect, test } from 'vitest';
import { Referee } from '../../rules';
import { scene, type Scene } from '../../rules/testing/scene';
import type { Scores } from '../types';
import { LastSecondsJudge } from './judge';
import { SITUATIONS } from './situations';

const scoresOf = (built: Scene): Scores => ({
  blue: new Referee({ treeValue: 140 }).score(built.state(), 'blue'),
});
const field = () => scene().robot('blue', 60, 110).block(0).inContainer('blue', 1);
const loose = () => field().block(1).onMat(20, 40);
const situation = SITUATIONS[0]!;
const judge = (start = loose()) =>
  new LastSecondsJudge(situation, { team: 'blue', treeValue: 140 }, scoresOf(start));

test('counts from what was there at the start, up and down', () => {
  const watched = judge();
  expect(watched.status).toMatchObject({ task: situation.title, value: 0, of: 0 });
  watched.update(null, null, scoresOf(field()));
  expect(watched.status.value).toBe(50);
  watched.update(null, null, scoresOf(loose().block(2).onMat(30, 40)));
  expect(watched.status.value).toBe(-50);
});

test('the signs follow the pieces, and are gone at the end', () => {
  const watched = judge();
  const points = () =>
    watched.status.marks.map((mark) => (mark.kind === 'stake' ? mark.points : NaN));
  expect(points()).toEqual(expect.arrayContaining([-50, 30]));
  watched.update(null, null, scoresOf(field()));
  expect(points()).toEqual([30]);
  watched.finish();
  expect(watched.status).toMatchObject({ marks: [], task: '' });
});

test('only the clock ends it, and what has come to rest counts', () => {
  const watched = judge();
  watched.update(null, null, scoresOf(field()));
  expect(watched.outcome).toBeNull();
  expect(watched.finish()).toEqual({ value: 50, because: situation.why });
  // The piece rolled out again after the robots had stopped.
  expect(watched.settle(scoresOf(loose())).value).toBe(0);
});
