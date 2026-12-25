import { describe, expect, test } from 'vitest';
import type { RuleEvent } from '../../rules/types';
import { scene, type RobotOptions, type Scene } from '../../rules/testing/scene';
import type { Breakable } from '../../sim/types';
import { toWorld, type Team } from '../../spec/field';
import type { SessionOptions } from '../types';
import { courseOf } from './course';
import { RampRunJudge } from './judge';

const OPTIONS: SessionOptions = {
  modeId: 'ramp-run',
  robotId: 'class-bot-plus',
  level: 'easy',
  treeValue: 140,
  team: 'blue',
  seed: 1,
};
const STEP = 1 / 120;
const { start, turn } = courseOf('blue');
const LINE_Z = start.from[1];
const LANE = (start.from[0] + start.to[0]) / 2;
const TURN_Z = turn.from[1];

type Spot = readonly [x: number, z: number];
const START: Spot = [LANE, LINE_Z + 0.5];
const AHEAD: Spot = [LANE, LINE_Z - 0.5];
const FAR: Spot = [LANE, TURN_Z + 0.05];
const TURNED: Spot = [LANE, TURN_Z - 0.05];
/** Looks at the nursery, in degrees. */
const HOME = -90;

const toPlan = ([x, z]: Spot): Spot => {
  const [x0, z0] = toWorld(0, 0);
  const [dx, dz] = toWorld(1, 1);
  return [(x - x0) / (dx - x0), (z - z0) / (dz - z0)];
};

/** The robot at a place of the field in metres, with its block in the claw. */
function robotAt(at: Spot, options: RobotOptions = {}, isLoaded = true): Scene {
  const [xIn, yIn] = toPlan(at);
  const shown = scene().robot('blue', xIn, yIn, options);
  return isLoaded ? shown.block(0).inClaw('blue', xIn, yIn) : shown.block(0).onMat(12, 100);
}

/** Lets the judge see a robot that drives in straight lines at one speed, in m/s, hand first. */
class Run {
  readonly judge = new RampRunJudge(OPTIONS);
  time = 0;
  private at: Spot;

  constructor(
    from: Spot,
    private readonly isLoaded = true,
  ) {
    this.at = from;
    this.wait(0.1);
  }

  show(shown: Scene, seconds = STEP, events: readonly RuleEvent[] = []): this {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      this.time += STEP;
      if (!this.judge.outcome) this.judge.update(shown.state(this.time), events);
    }
    return this;
  }

  wait(seconds: number): this {
    return this.show(robotAt(this.at, {}, this.isLoaded), seconds);
  }

  drive(speed: number, ...way: readonly Spot[]): this {
    for (const to of way) {
      const from = this.at;
      const heading = to[1] > from[1] ? HOME : 90;
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const steps = Math.ceil(length / speed / STEP - 1e-6);
      for (let i = 1; i <= steps; i++) {
        const share = Math.min((i * speed * STEP) / length, 1);
        this.at = [from[0] + share * (to[0] - from[0]), from[1] + share * (to[1] - from[1])];
        this.show(robotAt(this.at, { heading, velocity: [speed, 0, 0] }, this.isLoaded));
      }
      this.at = to;
    }
    return this;
  }
}

const event = (team: Team): RuleEvent =>
  ({ team, rule: 'P-CROSS', points: -25, time: 1 }) as RuleEvent;

describe('a good run', () => {
  test('is worth the time from the start line to the finish line, to the thousandth', () => {
    const { judge } = new Run(START).drive(1.03, AHEAD, FAR, TURNED, FAR, START);
    const way = 2 * (LINE_Z - TURNED[1]);
    expect(judge.outcome!.value).toBeCloseTo(way / 1.03, 1);
    // One step of 6 mm that starts 2 mm before the line: two thirds of the step count.
    const one = new Run([LANE, LINE_Z + 0.002]).drive(0.006 / STEP, [LANE, LINE_Z - 0.004]);
    expect(one.judge.status.value).toBeCloseTo((2 / 3) * STEP, 6);
  });

  test('goes through four steps, each with its own lines and task', () => {
    const seen: unknown[] = [];
    const look = ({ judge }: Run): void => {
      const { task, done, value, marks } = judge.status;
      seen.push([task, done, value !== null, marks.map((mark) => 'label' in mark && mark.label)]);
    };
    const waiting = new Run(START, false);
    look(waiting);
    const run = new Run(START);
    look(run);
    look(run.drive(1, FAR));
    look(run.drive(1, TURNED));
    look(run.drive(1, FAR));
    look(run.drive(1, START));
    expect(seen).toEqual([
      ['Take the block.', 0, false, ['start', 'turn']],
      ['Drive over the start line.', 1, false, ['start', 'turn']],
      ['Over the bumper to the turn line!', 2, true, ['turn']],
      ['Turn round on the spot!', 3, true, ['finish']],
      ['Home over the bumper!', 3, true, ['finish']],
      [expect.stringMatching(/^\d\.\d s to the turn, \d\.\d s back\.$/), 4, true, ['finish']],
    ]);
  });

  test('whoever comes home backwards is not told to turn round before it is there', () => {
    const run = new Run(START).drive(1, TURNED);
    const task = (at: Spot, heading: number, speed: number) =>
      run.show(robotAt(at, { heading, velocity: [0, 0, speed] })).judge.status.task;
    const [AWAY, ROUND, BACK] = [90, 'Turn round on the spot!', 'Home over the bumper!'];
    expect(task(TURNED, AWAY, -0.2)).toBe(ROUND);
    expect(task(TURNED, AWAY, 0.05)).toBe(ROUND);
    expect(task(TURNED, AWAY, 0.15)).toBe(BACK);
    expect(task(FAR, AWAY, 0)).toBe(BACK);
    // Halfway round nobody drives home, however the robot slides.
    expect(task(FAR, 0, 0.5)).toBe(ROUND);
    expect(task(START, AWAY, 1)).toBe(ROUND);
    expect(run.judge.outcome).toBeNull();
  });

  test('ends only when the hand points home, so backwards is no short cut', () => {
    const run = new Run(START).drive(1, TURNED);
    run.show(robotAt(FAR, { velocity: [0, 0, 1] })).show(robotAt(START, { velocity: [0, 0, 1] }));
    expect(run.judge.status).toMatchObject({ done: 3, task: 'Turn round on the spot!' });
    run.show(robotAt(START, { heading: HOME - 60, yawRate: 3 }), 0.5);
    expect(run.judge.outcome).toBeNull();
    const before = run.judge.status.value!;
    run.show(robotAt(START, { heading: HOME - 40, yawRate: 3 }));
    expect(run.judge.outcome!.value).toBeCloseTo(before + STEP, 6);
  });

  test('a robot that passes the turn line beside its end has turned, too', () => {
    const beside = turn.to[0] + 0.05;
    const run = new Run(START).drive(1, AHEAD, [beside, TURN_Z + 0.1], [beside, TURN_Z - 0.05]);
    expect(run.judge.status.done).toBe(3);
  });

  test('a long stop is the hint for next time', () => {
    const { judge } = new Run(START).drive(1, FAR).wait(1.5).drive(1, TURNED, FAR, START);
    expect(judge.outcome!.because).toBe('You stood still for 1.5 s. Keep rolling.');
  });

  test('a wait before the start costs nothing', () => {
    const { judge } = new Run(START).wait(20).drive(1, FAR, TURNED, FAR, START);
    expect(judge.outcome!.value).toBeLessThan(10);
    expect(judge.outcome!.because).toMatch(/to the turn/);
  });
});

describe('before the start', () => {
  test.each([
    ['class-bot-plus', 'Take the block.'],
    ['tree-lifter', 'Take all three pieces.'],
    ['roller-tube', 'Take all three pieces.'],
  ])('the countdown already names the load of the %s', (robotId, task) => {
    expect(new RampRunJudge({ ...OPTIONS, robotId }).status.task).toBe(task);
  });

  test('without the whole load the line starts nothing', () => {
    const { judge } = new Run(START, false).drive(1, FAR, TURNED, FAR, START);
    expect(judge.outcome).toBeNull();
    expect(judge.status).toMatchObject({ done: 0, value: null });
  });

  test('a robot that takes its load beyond the line is sent back', () => {
    const { judge } = new Run(AHEAD);
    expect(judge.status.task).toBe('Go back behind the start line.');
    expect(judge.status.value).toBeNull();
  });

  test('coming back over the line does not start the time', () => {
    const run = new Run(AHEAD).drive(1, START);
    expect(run.judge.status).toMatchObject({ done: 1, value: null });
    expect(run.drive(1, AHEAD).judge.status).toMatchObject({ done: 2 });
  });

  test('the way past the end of the line starts nothing', () => {
    const beside = start.to[0] + 0.05;
    const run = new Run([beside, LINE_Z + 0.5]).drive(1, [beside, LINE_Z - 0.2]);
    expect(run.judge.status).toMatchObject({ done: 1, value: null });
  });

  test('a penalty or a rescue costs nothing yet', () => {
    const run = new Run(START).show(robotAt(START, { rescueIn: 2 }), 1, [event('blue')]);
    expect(run.judge.outcome).toBeNull();
  });

  test('a block that fell over ends the drill, one that stands can be taken again', () => {
    const upright = robotAt(START, {}, false);
    const lying = robotAt(START, {}, false).tilt(0, 90);
    expect(new Run(START).show(upright, 5).judge.outcome).toBeNull();
    expect(new Run(START).show(lying, 0.2).judge.outcome).toBeNull();
    expect(new Run(START).show(lying, 1).judge.outcome).toEqual({
      value: null,
      because: 'A block fell over. No robot can pick it up.',
    });
  });
});

describe('a run that does not count', () => {
  const outcomeOf = ({ judge }: Run) => judge.outcome;

  test('back before the turn line', () => {
    const short: Spot = [LANE, TURN_Z + 0.01];
    expect(outcomeOf(new Run(START).drive(1, FAR, short, FAR, START))).toEqual({
      value: null,
      because: 'You came back before the turn line.',
    });
  });

  test('past the finish line on the side of the nursery', () => {
    const beside = start.to[0] + 0.05;
    const run = new Run(START).drive(1, FAR, TURNED, [beside, 0], [beside, LINE_Z + 0.1]);
    expect(outcomeOf(run)).toEqual({ value: null, because: expect.stringMatching(/missed/) });
  });

  test('a lost block, but not a grip that is missing for a moment', () => {
    const lost = robotAt(AHEAD, {}, false);
    const run = () => new Run(START).drive(1, AHEAD);
    expect(outcomeOf(run().show(lost, 0.2))).toBeNull();
    expect(outcomeOf(run().show(lost, 0.3))).toEqual({ value: null, because: 'You lost a block.' });
  });

  test('a penalty of the own team, not one of the other team', () => {
    const run = (team: Team) =>
      new Run(START).drive(1, AHEAD).show(robotAt(AHEAD), STEP, [event(team)]);
    expect(outcomeOf(run('red'))).toBeNull();
    expect(outcomeOf(run('blue'))).toEqual({
      value: null,
      because: expect.stringMatching(/this run does not count/),
    });
  });

  test('a rescue', () => {
    const run = new Run(START).drive(1, AHEAD).show(robotAt(AHEAD, { rescueIn: 3 }));
    expect(outcomeOf(run)).toEqual({ value: null, because: 'The robot had to be lifted out.' });
  });

  test('a chain that jumps off in a crash, but not a hard hit without harm', () => {
    const run = (broken: readonly Breakable[]) => {
      const damage = { hardHits: 1, broken, worn: broken, hitAgo: 0 };
      return new Run(START).drive(1, AHEAD).show(robotAt(AHEAD, { damage }));
    };
    expect(outcomeOf(run([]))).toBeNull();
    expect(outcomeOf(run(['left-front-chain']))).toEqual({
      value: null,
      because: 'The left front chain came off: this run does not count.',
    });
  });

  test('the end of the clock', () => {
    const { judge } = new Run(START).drive(1, FAR);
    expect(judge.finish()).toEqual({ value: null, because: 'You did not reach the finish line.' });
    expect(judge.outcome).not.toBeNull();
  });
});
