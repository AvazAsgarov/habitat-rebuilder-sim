import { describe, expect, test } from 'vitest';
import type { RuleEvent } from '../../rules/types';
import { scene, type Scene } from '../../rules/testing/scene';
import type { Team } from '../../spec/field';
import type { SessionOptions } from '../types';
import { NurseryRushJudge } from './judge';

const options = (robotId: string, team: Team = 'blue'): SessionOptions => ({
  modeId: 'nursery-rush',
  robotId,
  level: 'easy',
  treeValue: 140,
  team,
  seed: 1,
  opponent: { robotId, skill: 'rookie' },
});
const STEP = 1 / 120;

/** Plan inches. Home is beyond the bumper, which ends at 71. */
type Spot = readonly [xIn: number, yIn: number];
const NURSERY: Record<Team, Spot> = { blue: [50, 100], red: [90, 100] };
const ACROSS: Record<Team, Spot> = { blue: [34, 50], red: [107, 50] };
const MIDDLE_OF_BUMPER = 76;

/** Both robots stand in the nursery with empty hands, unless a test moves them. */
const field = (own: Scene = scene()): Scene => {
  const at = own.state().robots.map((robot) => robot.team);
  for (const team of ['blue', 'red'] as const) {
    if (!at.includes(team)) own.robot(team, ...NURSERY[team]);
  }
  return own;
};

class Rush {
  readonly judge: NurseryRushJudge;
  time = 0;

  constructor(robotId = 'class-bot-plus', team: Team = 'blue') {
    this.judge = new NurseryRushJudge(options(robotId, team));
  }

  show(shown: Scene, seconds = 0.5, events: readonly RuleEvent[] = []): this {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      this.time += STEP;
      this.judge.update(field(shown).state(this.time), events);
    }
    return this;
  }

  get task(): string {
    return this.judge.status.task;
  }
  get done(): number {
    return this.judge.status.done;
  }
}

/** A stack of these kinds in the hand of a robot, the lowest first. Ids count up from `first`. */
function carry(team: Team, at: Spot, kinds: string, first = 0): Scene {
  const shown = scene().robot(team, ...at);
  return load(shown, team, at, kinds, first);
}
function load(shown: Scene, team: Team, at: Spot, kinds: string, first = 0) {
  [...kinds].forEach((kind, i) => {
    const piece = kind === 'b' ? shown.block(first + i) : shown.cone(first + i);
    if (i === 0) piece.inClaw(team, ...at);
    else piece.on(first + i - 1);
  });
  return shown;
}

describe('a robot that carries one piece', () => {
  test('is told every step until the set is at home', () => {
    const rush = new Rush();
    expect(rush.judge.status).toMatchObject({ task: 'Take a block.', done: 0, of: 4, value: 0 });

    rush.show(carry('blue', NURSERY.blue, 'b'));
    expect([rush.task, rush.done]).toEqual(['Bring it over the bumper.', 1]);
    rush.show(carry('blue', ACROSS.blue, 'b'));
    expect([rush.task, rush.done]).toEqual(['Set it down upright.', 1]);

    const one = (): Scene => scene().block(0).onMat(20, 40);
    rush.show(one().robot('blue', ...ACROSS.blue)).show(one());
    expect([rush.task, rush.done]).toEqual(['Take a block.', 1]);
    const two = (): Scene => one().block(1).onMat(30, 40);
    rush.show(load(one().robot('blue', ...NURSERY.blue), 'blue', NURSERY.blue, 'b', 1));
    expect([rush.task, rush.done]).toEqual(['Bring it over the bumper.', 2]);
    rush.show(two().robot('blue', ...ACROSS.blue)).show(two());
    expect([rush.task, rush.done]).toEqual(['Take a cone.', 2]);
    rush.show(load(two().robot('blue', ...NURSERY.blue), 'blue', NURSERY.blue, 'c', 2));
    expect([rush.task, rush.done]).toEqual(['Bring it over the bumper.', 3]);
    expect(rush.judge.outcome).toBeNull();

    const before = rush.time;
    rush.show(load(two().robot('blue', ...ACROSS.blue), 'blue', ACROSS.blue, 'c', 2));
    const { value, steps, because } = rush.judge.outcome!;
    expect(value).toBeCloseTo(before + STEP, 5);
    expect(steps).toHaveLength(4);
    expect(steps!.at(-1)).toBe(value);
    expect([...steps!].sort((a, b) => a - b)).toEqual(steps);
    expect(because).toMatch(/^First! The rival had 0 of 4\. Your longest step: .+, \d+\.\d s\.$/);
    expect(rush.done).toBe(4);
  });

  test('a piece that is not needed goes back', () => {
    const rush = new Rush();
    const home = scene().block(0).onMat(20, 40).block(1).onMat(30, 40);
    rush.show(load(home.robot('blue', ...NURSERY.blue), 'blue', NURSERY.blue, 'b', 2));
    expect([rush.task, rush.done]).toEqual(['You do not need this one. Put it back.', 2]);
  });
});

describe('a robot that carries three', () => {
  test('is asked for the pieces in the order that its hand needs', () => {
    const rush = new Rush('tree-lifter');
    expect(rush.task).toBe('Take a cone.');
    rush.show(carry('blue', NURSERY.blue, 'c'));
    expect([rush.task, rush.done]).toEqual(['Take a block.', 1]);
    rush.show(carry('blue', NURSERY.blue, 'bc'));
    expect([rush.task, rush.done]).toEqual(['Take a block.', 2]);
    rush.show(carry('blue', NURSERY.blue, 'bbc'));
    expect([rush.task, rush.done]).toEqual(['Bring them over the bumper.', 3]);
    expect(rush.judge.outcome).toBeNull();
    rush.show(carry('blue', ACROSS.blue, 'bbc'));
    expect(rush.judge.outcome!.value).toBeGreaterThan(1);
  });

  test('opens its hand for the next piece without losing the first', () => {
    const [x, y] = NURSERY.blue;
    const rush = new Rush('tree-lifter').show(carry('blue', [x, y], 'c', 5));
    const above = (): Scene =>
      carry('blue', [x, y], 'c', 5).part('robot:blue:mechanism', 'piece:5');
    rush.show(above(), 1);
    expect([rush.task, rush.done]).toEqual(['Take a block.', 1]);
    rush.show(carry('blue', [x, y], 'bc', 4));
    expect(rush.done).toBe(2);
    // It drives away without it.
    rush.show(
      scene()
        .robot('blue', x, y)
        .cone(5)
        .onMat(x + 4, y),
    );
    expect([rush.task, rush.done]).toEqual(['Take a cone.', 0]);
  });

  test('brings blocks home first when it began with them: no cone gets under a block', () => {
    const rush = new Rush('roller-tube');
    rush.show(carry('blue', NURSERY.blue, 'bb'));
    expect([rush.task, rush.done]).toEqual(['Bring them over the bumper.', 2]);
  });

  test('a third block brings nothing', () => {
    const rush = new Rush('tree-lifter');
    rush.show(carry('blue', NURSERY.blue, 'bbb'));
    expect(rush.done).toBe(2);
  });
});

describe('what counts as at home', () => {
  const home = (): Scene => scene().block(0).onMat(20, 40).block(1).onMat(30, 40);
  const isWon = (shown: Scene, seconds?: number): boolean =>
    new Rush().show(shown, seconds).judge.outcome !== null;

  test('anywhere behind the bumper, also in a container', () => {
    expect(isWon(home().cone(2).onMat(40, 40))).toBe(true);
    expect(isWon(scene().tree([0, 1, 2], 'blue', 0))).toBe(true);
  });

  test('not on the bumper, beside the nursery or on the other side', () => {
    expect(isWon(home().cone(2).onMat(40, MIDDLE_OF_BUMPER))).toBe(false);
    expect(isWon(home().cone(2).onMat(30, 100))).toBe(false);
    expect(isWon(home().cone(2).onMat(90, 40))).toBe(false);
  });

  test('not when it fell over', () => {
    expect(isWon(home().cone(2).onMat(40, 40).tilt(2, 30))).toBe(false);
  });

  test('a piece that reaches over the bumper, in the hand of a robot that is not across', () => {
    const reach = (): Scene =>
      home()
        .robot('blue', 34, 84)
        .cone(2)
        .onMat(34, 68)
        .move(2, [0, 0.1, 0])
        .part('mat', 'piece:2');
    const rush = new Rush().show(reach().grip('blue', 2));
    expect([rush.done, rush.judge.outcome]).toEqual([3, null]);
  });

  test('a piece on its way counts once it rests, and one that was set down stays', () => {
    const pushed = new Rush().show(home().cone(2).onMat(45, 90));
    pushed.show(home().cone(2).onMat(40, 40).speed(2, 0.3), 2);
    expect(pushed.judge.outcome).toBeNull();
    pushed.show(home().cone(2).onMat(40, 40));
    expect(pushed.judge.outcome!.value).toBeGreaterThan(2);

    const rush = new Rush().show(carry('blue', ACROSS.blue, 'b'));
    const swaying = scene()
      .robot('blue', ...ACROSS.blue)
      .block(0)
      .onMat(34, 50)
      .speed(0, 0.2);
    expect(rush.show(swaying).done).toBe(1);
    expect(rush.show(swaying.tilt(0, 90)).done).toBe(0);
  });

  test('a piece that falls over takes its step back, and the next one counts anew', () => {
    const rush = new Rush().show(home());
    expect(rush.done).toBe(2);
    rush.show(home().tilt(1, 90));
    expect([rush.done, rush.task]).toEqual([1, 'Take a block.']);
    const later = rush.time;
    rush.show(home().tilt(1, 90).block(5).onMat(40, 40).cone(2).onMat(50, 40));
    expect(rush.judge.outcome!.steps![1]).toBeGreaterThan(later);
  });
});

describe('the rival', () => {
  test('is watched with the same steps', () => {
    const rush = new Rush();
    expect(rush.judge.status.rival).toEqual({ done: 0, of: 4 });
    rush.show(carry('red', NURSERY.red, 'bc'));
    expect(rush.judge.status).toMatchObject({ done: 0, rival: { done: 2, of: 4 } });
  });

  test('ends the drill when it is first', () => {
    const rush = new Rush('tree-lifter');
    const shown = carry('red', ACROSS.red, 'bbc', 10);
    load(shown.robot('blue', ...NURSERY.blue), 'blue', NURSERY.blue, 'bc');
    rush.show(shown);
    expect(rush.judge.outcome).toEqual({
      value: null,
      because: 'The rival was first. You had 2 of 4: the third piece was missing.',
    });
    expect(rush.judge.status).toMatchObject({ value: null, rival: { done: 4 } });
  });

  test('in the same step the player is first', () => {
    const rush = new Rush('tree-lifter', 'red');
    const shown = carry('red', ACROSS.red, 'bbc', 10);
    rush.show(load(shown.robot('blue', ...ACROSS.blue), 'blue', ACROSS.blue, 'bbc'));
    expect(rush.judge.outcome!.value).not.toBeNull();
  });
});

describe('what ends a run', () => {
  const event = (team: Team): RuleEvent => ({
    rule: 'P-HIT',
    team,
    points: -50,
    time: 1,
    pieces: [],
    at: [0, 0, 0],
  });

  test('a penalty of the player, but not one of the rival', () => {
    expect(new Rush().show(scene(), STEP, [event('red')]).judge.outcome).toBeNull();
    const { outcome } = new Rush().show(scene(), STEP, [event('blue')]).judge;
    expect(outcome).toMatchObject({ value: null });
    expect(outcome!.because).toMatch(/this run does not count/);
  });

  test('a rescue', () => {
    const lifted = scene().robot('blue', ...NURSERY.blue, { rescueIn: 4 });
    expect(new Rush().show(lifted, STEP).judge.outcome).toEqual({
      value: null,
      because: 'The robot had to be lifted out.',
    });
  });

  test('a chain that jumps off the own robot, but not off the rival', () => {
    const damage = {
      hardHits: 1,
      broken: ['right-rear-chain'],
      worn: ['right-rear-chain'],
      hitAgo: 0,
    } as const;
    const crash = (team: Team) => scene().robot(team, ...NURSERY[team], { damage });
    expect(new Rush().show(crash('red'), STEP).judge.outcome).toBeNull();
    expect(new Rush().show(crash('blue'), STEP).judge.outcome).toEqual({
      value: null,
      because: 'The right rear chain came off: this run does not count.',
    });
  });

  test('the end of the time, with what there is', () => {
    expect(new Rush().judge.finish()).toEqual({
      value: null,
      because: 'You had 0 of 4: the first piece was missing.',
    });
    const rush = new Rush('tree-lifter').show(carry('blue', NURSERY.blue, 'bbc'));
    expect(rush.judge.finish().because).toBe('You had 3 of 4: the way home was missing.');
    expect(rush.judge.finish()).toBe(rush.judge.outcome);
  });
});
