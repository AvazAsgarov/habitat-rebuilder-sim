import { describe, expect, test } from 'vitest';
import { DRIVES, ROBOT_HALF, scene, type Scene } from '../../rules/testing/scene';
import { BLOCK } from '../../spec/pieces';
import { inches } from '../../spec/units';
import { Scoreboard } from '../scoreboard';
import { judgeCalls, type Violation } from './calls';
import { Truth } from './truth';

const RATE = 120;
const HALF_IN = ROBOT_HALF[0] / inches(1);
/** Both robots parked at home, unless a test puts them somewhere else. */
const field = (): Scene => scene().robot('blue', 30, 76).robot('red', 111, 76);

/** Shows it one scene after the other, each for so many seconds. */
function watch(...parts: readonly (readonly [seconds: number, scene: Scene])[]): Truth {
  const truth = new Truth();
  const board = new Scoreboard(parts[0]![1].state(), 140);
  let step = 0;
  for (const [seconds, part] of parts) {
    for (let i = 0; i < seconds * RATE; i++) {
      const state = part.state(++step / RATE);
      truth.watch(state, board.watch(state), board);
    }
  }
  return truth;
}
const what = (log: readonly Violation[]) =>
  log.map(({ rule, team, isOpen }) => `${team} ${rule}${isOpen ? '?' : ''}`);

describe('a robot at the line in the middle', () => {
  /** Its edge, in inches past the line between the two tapes. */
  const past = (gap: number) => field().robot('blue', 70.5 - HALF_IN + gap, 50, DRIVES);

  test('is one crossing behind both tapes, and can be called as soon as it is on the second', () => {
    const { log } = watch([1, field()], [1, past(0.5)], [2, past(8)], [0.5, past(0.5)]);
    expect(what(log)).toEqual(['blue P-CROSS']);
    expect(log[0]!.time).toBeCloseTo(2, 1);
    expect(log[0]!.until).toBeCloseTo(4.5, 1);
    const { verdicts } = judgeCalls([{ rule: 'P-CROSS', team: 'blue', time: 1.1 }], log);
    expect(verdicts[0]!.kind).toBe('right');
  });

  test('on the second tape is something to argue about', () => {
    expect(what(watch([1, field()], [1, past(0.5)]).log)).toEqual(['blue P-CROSS?']);
  });

  test('before the line has done nothing', () => {
    expect(watch([1, field()], [1, past(-0.1)]).log).toEqual([]);
  });
});

describe('robots that meet', () => {
  /** Red stands, and Blue drives towards it in the nursery. Metres per second. */
  const meet = (speed: number) =>
    scene()
      .robot('blue', 62, 110, { heading: 0, velocity: [speed, 0, 0], ...DRIVES })
      .robot('red', 78, 110);
  const touch = (speed: number) =>
    meet(speed).touch('robot:blue:drivetrain', 'robot:red:drivetrain');

  test('a fast one has hit the other', () => {
    expect(what(watch([0.5, meet(0.8)], [0.1, touch(0.8)], [1, touch(0)]).log)).toEqual([
      'blue P-HIT',
    ]);
  });

  test('a push without a crash is something to argue about, however fast it is', () => {
    /** Side by side they drive on, and only the wheels of Blue do the work. */
    const pushed = Array.from({ length: 20 }, (_, i) => {
      const x = 62 + i;
      const both = scene()
        .robot('blue', x, 110, { heading: 0, velocity: [0.6, 0, 0], ...DRIVES })
        .robot('red', x + 16, 110, { velocity: [0.6, 0, 0] })
        .touch('robot:blue:drivetrain', 'robot:red:drivetrain');
      return [0.05, both] as const;
    });
    expect(what(watch([0.5, meet(0)], ...pushed).log)).toContain('blue P-HIT?');
  });

  test('a slow touch could be a hit of either', () => {
    const { log } = watch([0.5, meet(0.1)], [1, touch(0.1)]);
    expect(what(log)).toEqual(['blue P-HIT?', 'red P-HIT?']);
  });
});

describe('a fourth loose piece', () => {
  const strewn = (count: number): Scene => {
    const built = field().robot('blue', 30, 76, DRIVES);
    for (let id = 0; id < count; id++) built.block(id).onMat(10 + 6 * id, 60);
    return built;
  };

  test('counts after a second, and can be called as soon as it lies there', () => {
    const { log } = watch([1, strewn(3)], [3, strewn(4)], [2, strewn(3)]);
    expect(what(log)).toEqual(['blue P-FIELD']);
    expect(log[0]!.time).toBeCloseTo(2, 1);
    const { verdicts } = judgeCalls([{ rule: 'P-FIELD', team: 'blue', time: 1.1 }], log);
    expect(verdicts[0]!.kind).toBe('right');
  });

  test('is something to argue about when it is gone before that', () => {
    expect(what(watch([1, strewn(3)], [0.8, strewn(4)], [2, strewn(3)]).log)).toEqual([
      'blue P-FIELD?',
    ]);
  });

  test('that is gone for a moment is no second mistake', () => {
    const { log } = watch([1, strewn(3)], [2, strewn(4)], [0.8, strewn(3)], [2, strewn(4)]);
    expect(what(log)).toEqual(['blue P-FIELD']);
    expect(log[0]!.until).toBeCloseTo(5.8, 1);
  });
});

test('a robot that is lifted is seen for as long as that takes, but not for ever', () => {
  const lifted = field().robot('red', 90, 50, { rescueIn: 4 });
  const { log } = watch([1, field()], [3, lifted], [1, field()]);
  expect(what(log)).toEqual(['red P-TOUCH']);
  expect(log[0]!.until).toBeCloseTo(4, 1);
  expect(watch([1, field()], [20, lifted]).log[0]!.until).toBeCloseTo(8, 1);
});

test('what is still going on is known only when it is over', () => {
  const lifted = field().robot('red', 90, 50, { rescueIn: 4 });
  expect(watch([2, field()]).known).toBeCloseTo(2, 6);
  expect(watch([2, field()], [3, lifted]).known).toBeCloseTo(2, 1);
  expect(watch([2, field()], [3, lifted], [1, field()]).known).toBeCloseTo(6, 6);
});

describe('the picture of the end', () => {
  const finish = (last: Scene): string[] => {
    const state = last.state(180);
    const board = new Scoreboard(state, 140);
    board.settle(state, 180, true);
    const truth = new Truth();
    truth.finish(state, board);
    expect(truth.known).toBe(Infinity);
    return what(truth.log);
  };

  test('a piece on the mat is loose', () => {
    expect(finish(field().block(1).onMat(20, 100))).toEqual(['blue P-LOOSE']);
  });

  test('a piece that is still held is something to argue about, and in the nursery it is free', () => {
    const holding = (x: number, y: number): Scene =>
      scene()
        .robot('red', 111, 76)
        .robot('blue', x, y)
        .block(1)
        .inClaw('blue', x, y - 12);
    expect(finish(holding(30, 60))).toEqual(['blue P-HELD?']);
    expect(finish(holding(70, 115))).toEqual([]);
  });

  test('two trees that touch are wrong, and with a hair between them nobody can say', () => {
    const trees = (air: number) =>
      field()
        .tree([1, 2, 3], 'red', 0, -BLOCK.radius)
        .tree([4, 5, 6], 'red', 0, BLOCK.radius + air);
    expect(finish(trees(0.02))).toEqual([]);
    expect(finish(trees(0.001).touch('piece:1', 'piece:4'))).toContain('red P-TREE');
    expect(finish(trees(0.001))).toEqual(['red P-TREE?']);
  });
});
