import { describe, expect, test } from 'vitest';
import { EXPERT, type OverBumper } from '../../src/control/autopilot';
import type { Answer, DrillJob } from './jobs';
import { runsOf } from './summary';

const run = (value: number | null, job: Partial<DrillJob>): Answer => ({
  job: {
    type: 'drill',
    drill: 'ramp-run',
    robotId: 'digger',
    team: 'blue',
    pace: 'calm',
    player: 'learner',
    accuracy: EXPERT,
    seed: 1,
    ...job,
  },
  value,
  because: '',
});

test('the runs of one drill, one robot and one speed, in the order of their seeds', () => {
  const answers = [
    run(3.14159, { seed: 2 }),
    run(5, { seed: 1, robotId: 'crane' }),
    run(null, { seed: 1 }),
    run(7, { seed: 1, drill: 'precision' }),
    run(8, { seed: 1, pace: 'full' }),
    run(9, { player: 'expert' }),
    { job: { type: 'miss', robotId: 'digger', trip: 0, take: 0 }, allowed: 12 } as const,
  ];
  expect(runsOf(answers, 'ramp-run', 'digger', 'calm')).toEqual({
    expert: [9],
    learner: [null, 3.14],
  });
});

describe('the ways over the bumper', () => {
  const way = (overBumper: OverBumper, expert: number | null, learner: number | null): Answer[] => [
    run(expert, { player: 'expert', accuracy: { ...EXPERT, overBumper } }),
    run(learner, { accuracy: { ...EXPERT, overBumper } }),
  ];
  const chosen = (...answers: Answer[][]) =>
    runsOf(answers.flat(), 'ramp-run', 'digger', 'calm').expert[0];

  test('the stars come from the fastest one', () => {
    expect(chosen(way('slowly', 7, 9), way('briefly', 5, 6), way('fast', 4, 5))).toBe(4);
    expect(chosen(way('slowly', 7, 9), way('briefly', 7.2, 6), way('fast', 7, 5))).toBe(7);
    expect(chosen(way('slowly', 7, 9))).toBe(7);
  });

  test('one on which anybody loses the load does not count', () => {
    expect(chosen(way('slowly', 7, 9), way('briefly', 5, 6), way('fast', 4, null))).toBe(5);
    expect(chosen(way('slowly', 7, 9), way('briefly', null, 6), way('fast', 4, 5))).toBe(4);
    expect(chosen(way('slowly', 7, null), way('briefly', 5, null), way('fast', null, 5))).toBe(7);
  });
});
