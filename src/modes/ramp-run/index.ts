import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { rampRunSetup } from './course';
import { RampRunJudge } from './judge';

export const rampRun: ModeDefinition = {
  id: 'ramp-run',
  title: 'Ramp run',
  summary: 'Take a full load over the bumper, turn, and bring it back. Race your best run.',
  teaches: 'Crossing the bumper fast without losing a piece',
  seconds: 90,
  drill: {
    measure: { label: 'Time', unit: 's', better: 'lower' },
    targets: starTargets('ramp-run', 'lower', 0.1),
    ghost: true,
    createJudge: (options) => new RampRunJudge(options),
  },
  createSetup: rampRunSetup,
};
