import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { rampRunSetup, wayDone } from './course';
import { RampRunJudge } from './judge';

/**
 * The learner of the measurement knows the way. A beginner stops at the turn, thinks and turns in
 * taps, and a clean run like that has earned the first star, too. The tests let one try it.
 */
const TIME_TO_THINK = 1.6;

export const rampRun: ModeDefinition = {
  id: 'ramp-run',
  title: 'Ramp run',
  group: 'train',
  summary: 'Over the bumper and back',
  teaches: 'Crossing the bumper fast without losing a piece',
  seconds: 90,
  drill: {
    measure: { label: 'Time', unit: 's', better: 'lower' },
    targets: starTargets('ramp-run', 'lower', 0.1, TIME_TO_THINK),
    ghost: { wayDone },
    createJudge: (options) => new RampRunJudge(options),
  },
  createSetup: rampRunSetup,
};
