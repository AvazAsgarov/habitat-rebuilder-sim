import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { PrecisionJudge } from './judge';
import { precisionSetup } from './layout';

const targets = starTargets('precision', 'higher', 1);

export const precision: ModeDefinition = {
  id: 'precision',
  title: 'Precision',
  summary: 'A second tree in one container',
  teaches: 'Placing without touching the wall or the other tree',
  seconds: 120,
  drill: {
    measure: { label: 'Smallest room', unit: 'mm', better: 'higher' },
    targets,
    // Less room than for the first star is closer than a student should risk.
    createJudge: ({ pace = 'full', ...options }) =>
      new PrecisionJudge(options, targets({ robotId: options.robotId, pace })[0]),
  },
  createSetup: precisionSetup,
};
