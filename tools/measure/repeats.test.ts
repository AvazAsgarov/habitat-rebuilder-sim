import { expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../../src/control/autopilot';
import type { DrillJob } from './jobs';
import { withoutRepeats } from './repeats';

const jobs = (drill: string, player: DrillJob['player']): DrillJob[] =>
  Array.from({ length: 16 }, (_, i) => ({
    type: 'drill',
    drill,
    player,
    robotId: 'tree-lifter',
    accuracy: player === 'expert' ? EXPERT : LEARNER,
    pace: 'calm',
    team: (i + 1) % 4 < 2 ? 'blue' : 'red',
    seed: i + 1,
  }));

test.each([
  // The two sides of the field, and in Precision also the two ends of the container.
  ['ramp-run', 2],
  ['precision', 4],
  ['nursery-rush', 16],
  // A prepared situation is always the same, but for the two sides. A new one never is.
  ['last-seconds/missing-cone/cone', 2],
  ['last-seconds/new/best', 16],
])('the exact driver plays every start of %s once', (drill, starts) => {
  expect(withoutRepeats(jobs(drill, 'expert'))).toHaveLength(starts);
  expect(withoutRepeats(jobs(drill, 'learner'))).toHaveLength(16);
});
