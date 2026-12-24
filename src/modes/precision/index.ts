import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { PrecisionJudge } from './judge';
import { precisionSetup } from './layout';

const targets = starTargets('precision', 'higher', 1);

export const precision: ModeDefinition = {
  id: 'precision',
  title: 'Precision placement',
  summary: 'Set a tree into a container that already has one, with as much room as you can.',
  teaches: 'Placing without touching the wall or the other tree',
  seconds: 120,
  drill: {
    measure: { label: 'Smallest room', unit: 'mm', better: 'higher' },
    targets,
    // Less room than for the first star is closer than a student should risk.
    createJudge: (options) => new PrecisionJudge(options, targets(options.robotId)[0]),
  },
  createSetup: precisionSetup,
};
