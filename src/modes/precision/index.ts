import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { PrecisionJudge } from './judge';
import { precisionSetup } from './layout';

const targets = starTargets('precision', 'higher', 1);

export const precision: ModeDefinition = {
  id: 'precision',
  title: 'Precision',
  group: 'train',
  summary: 'A second tree in one container',
  seconds: 120,
  // The rulers lie on the mat beside the tree. From the place of the driver they are too small to read.
  camera: 'chase',
  drill: {
    measure: {
      label: 'Smallest room',
      place: 'to a wall or the other tree',
      unit: 'mm',
      better: 'higher',
    },
    targets,
    // A smaller gap than for the first star is closer than a student should risk.
    createJudge: ({ pace = 'full', ...options }) =>
      new PrecisionJudge(options, targets({ robotId: options.robotId, pace })[0]),
  },
  createSetup: precisionSetup,
};
