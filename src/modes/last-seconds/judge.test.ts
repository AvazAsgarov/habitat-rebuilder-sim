import { describe, expect, test } from 'vitest';
import { Referee } from '../../rules';
import { scene, type Scene } from '../../rules/testing/scene';
import type { WorldState } from '../../sim/types';
import type { Scores } from '../types';
import { LastSecondsJudge } from './judge';
import { SITUATIONS } from './situations';

const field = () => scene().robot('blue', 60, 110).block(0).inContainer('blue', 1);
const loose = () => field().block(1).onMat(20, 40);
/** Out of the nursery, with a block in the claw. */
const holding = () => scene().robot('blue', 20, 40).block(0).inContainer('blue', 1);
const inClaw = () => holding().block(1).inClaw('blue', 20, 28);
const situation = SITUATIONS[0]!;

/** During play the score says nothing about the hand, and after the end it does. */
const scoresOf = (state: WorldState, isOver = false): Scores => {
  const referee = new Referee({ treeValue: 140 });
  const score = isOver ? referee.score(state, 'blue') : referee.scoreSoFar(state, 'blue');
  return { blue: score };
};
function judge(start: Scene) {
  const state = start.state(0);
  const watched = new LastSecondsJudge(
    situation,
    { team: 'blue', treeValue: 140 },
    state,
    scoresOf(state),
  );
  let time = 0;
  /** For so long that everybody has noticed it. `counted`: the score is still that of this scene. */
  const show = (now: Scene, seconds = 0.5, counted = now): number => {
    for (const end = time + seconds; time < end; time += 0.1) {
      watched.update(now.state(time), null, scoresOf(counted.state(time)));
    }
    return watched.status.value!;
  };
  const points = (): number[] =>
    watched.status.marks.map((mark) => (mark.kind === 'stake' ? mark.points : NaN));
  return { watched, show, points };
}

test('counts from what was there at the start, up and down', () => {
  const { watched, show } = judge(loose());
  expect(watched.status).toMatchObject({ task: situation.title, value: 0, of: 0 });
  expect(show(field())).toBe(50);
  expect(show(loose().block(2).onMat(30, 40))).toBe(-50);
});

test('the signs follow the pieces, and are gone at the end', () => {
  const { watched, show, points } = judge(loose());
  expect(points()).toEqual(expect.arrayContaining([-50, 30]));
  show(field());
  expect(points()).toEqual([30]);
  watched.finish();
  expect(watched.status).toMatchObject({ marks: [], task: '' });
});

test('only the clock ends it, and what has come to rest counts', () => {
  const { watched, show } = judge(loose());
  show(field());
  expect(watched.outcome).toBeNull();
  expect(watched.finish()).toEqual({ value: 50, because: situation.why });
  // The piece rolled out again after the robots had stopped.
  expect(watched.settle(scoresOf(loose().state(), true)).value).toBe(0);
});

describe('a piece in the hand', () => {
  test('costs as much as a loose one, so lifting it changes nothing', () => {
    const { show, points } = judge(holding().block(1).onMat(20, 28));
    expect(show(inClaw())).toBe(0);
    expect(points().sort()).toEqual([-50, 30]);
  });

  test('is part of the start when the robot begins with it, and the end counts it only once', () => {
    const { watched, show, points } = judge(inClaw());
    expect(points().sort()).toEqual([-50, 30]);
    expect(show(inClaw())).toBe(0);
    expect(watched.finish().value).toBe(0);
    expect(watched.settle(scoresOf(inClaw().state(), true)).value).toBe(0);
  });

  test('does not make the points tremble when the hand loses touch for a moment', () => {
    const { show } = judge(inClaw());
    const slipped = holding().put(1, 'block', inClaw().piece(1).position);
    expect(show(slipped, 0.1, inClaw())).toBe(0);
    expect(show(inClaw(), 0.1)).toBe(0);
    expect(show(slipped, 0.5, inClaw())).toBe(50);
  });
});
