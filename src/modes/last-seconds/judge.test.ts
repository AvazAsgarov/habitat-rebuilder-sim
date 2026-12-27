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
  /** The clock ran out, and then everything came to rest like this. */
  const end = (now: Scene) => {
    watched.finish(now.state(time));
    return watched.settle(now.state(time), scoresOf(now.state(time), true));
  };
  return { watched, show, points, end };
}

test('counts from what was there at the start, up and down', () => {
  const { watched, show } = judge(loose());
  expect(watched.status).toMatchObject({
    task: `${situation.title}. Decide what brings most.`,
    value: 0,
    of: 0,
  });
  expect(show(field())).toBe(50);
  expect(show(loose().block(2).onMat(30, 40))).toBe(-50);
});

test('the signs follow the pieces, and are gone at the end', () => {
  const { watched, show, points } = judge(loose());
  expect(points()).toEqual(expect.arrayContaining([-50, 30]));
  show(field());
  expect(points()).toEqual([30]);
  watched.finish(field().state());
  expect(watched.status).toMatchObject({ marks: [], task: '' });
});

test('only the clock ends it, and what has come to rest counts', () => {
  const { watched, show, end } = judge(loose());
  show(field());
  expect(watched.outcome).toBeNull();
  expect(watched.finish(field().state())).toEqual({ value: 50, because: situation.why });
  // The piece rolled out again after the robots had stopped.
  expect(end(loose()).value).toBe(0);
});

describe('a piece in the hand', () => {
  test('costs as much as a loose one, so lifting it changes nothing', () => {
    const { show, points } = judge(holding().block(1).onMat(20, 28));
    expect(show(inClaw())).toBe(0);
    expect(points().sort()).toEqual([-50, 30]);
  });

  test('has a sign that says so, and on the mat it has not', () => {
    const { watched, show } = judge(holding().block(1).onMat(20, 28));
    const carried = () =>
      watched.status.marks.flatMap((mark) =>
        mark.kind === 'stake' && mark.points < 0 ? [mark.inHand] : [],
      );
    expect(carried()).toEqual([false]);
    show(inClaw());
    expect(carried()).toEqual([true]);
  });

  test('is part of the start when the robot begins with it, and the end counts it only once', () => {
    const { watched, show, points, end } = judge(inClaw());
    expect(points().sort()).toEqual([-50, 30]);
    expect(show(inClaw())).toBe(0);
    expect(watched.finish(inClaw().state()).value).toBe(0);
    expect(end(inClaw()).value).toBe(0);
  });

  test('does not make the points tremble when the hand loses touch for a moment', () => {
    const { show } = judge(inClaw());
    // Over a container, where nothing is loose.
    const over = () => holding().block(1).inContainer('blue', 2);
    expect(show(over(), 0.1, inClaw())).toBe(0);
    expect(show(inClaw(), 0.1)).toBe(0);
    expect(show(over(), 0.5, inClaw())).toBe(50);
  });
});

describe("a piece on the other team's side", () => {
  const UNFAIR = { mostStars: 2, because: expect.stringMatching(/other team's side/) };

  test('wins nothing when the hand has dropped it there', () => {
    const dropped = holding().block(1).onMat(121, 28);
    const { show, points, end } = judge(inClaw());
    expect(show(dropped, 0.1)).toBe(0);
    expect(show(dropped)).toBe(0);
    expect(points().sort()).toEqual([-50, 30]);
    expect(end(dropped)).toMatchObject({ value: 0, ...UNFAIR });
  });

  test('wins nothing when it was pushed over the tape, or into a container behind it', () => {
    for (const over of [field().block(1).onMat(75, 40), field().block(1).inContainer('red', 0)]) {
      const { show, end } = judge(loose());
      expect(show(over)).toBe(0);
      expect(end(over)).toMatchObject({ value: 0, ...UNFAIR });
    }
  });

  test('that ends on the own half of the tape is loose, and nothing else', () => {
    const close = field().block(1).onMat(70, 40);
    const { show, end } = judge(loose());
    expect(show(close)).toBe(0);
    expect(end(close)).toEqual({ value: 0, because: situation.why });
  });

  test('is never part of the best decision, however much the rest has won', () => {
    const start = () => field().block(1).onMat(20, 40).block(2).onMat(30, 40);
    const one = field().block(1).on(0).block(2).onMat(121, 40);
    const { show, end } = judge(start());
    expect(show(one)).toBe(80);
    expect(end(one)).toMatchObject({ value: 80, ...UNFAIR });
  });

  test('changes nothing when it lay there from the beginning', () => {
    const { show, end } = judge(loose().block(2).onMat(121, 40));
    const cleared = field().block(2).onMat(121, 60);
    expect(show(cleared)).toBe(50);
    expect(end(cleared)).toEqual({ value: 50, because: situation.why });
  });
});
