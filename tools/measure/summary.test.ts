import { expect, test } from 'vitest';
import { EXPERT } from '../../src/control/autopilot';
import type { Answer, DrillJob } from './jobs';
import { runsOf } from './summary';

const run = (value: number | null, job: Partial<DrillJob>): Answer => ({
  job: {
    type: 'drill',
    drill: 'jump',
    robotId: 'digger',
    team: 'blue',
    pace: 'calm',
    player: 'learner',
    skill: EXPERT,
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
    run(7, { seed: 1, drill: 'dance' }),
    run(8, { seed: 1, pace: 'full' }),
    run(9, { player: 'expert' }),
    { job: { type: 'miss', robotId: 'digger', trip: 0, take: 0 }, allowed: 12 } as const,
  ];
  expect(runsOf(answers, 'jump', 'digger', 'calm')).toEqual({ expert: [9], learner: [null, 3.14] });
});
