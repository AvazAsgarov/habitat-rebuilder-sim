import type { ModeDefinition } from '../types';
import { LastSecondsJudge } from './judge';
import { setUp } from './scene';
import { newSituation } from './seeded';
import { SECONDS, type Situation } from './situation';
import { SITUATIONS } from './situations';
import { explain, targetsOf } from './worth';

/** The first seeds are the prepared situations. */
export const situationOf = (seed: number): Situation => SITUATIONS[seed - 1] ?? newSituation(seed);

export const lastSeconds: ModeDefinition = {
  id: 'last-seconds',
  title: 'Last 30 seconds',
  group: 'train',
  summary: 'What is worth doing now?',
  teaches: 'Deciding what to do with the last half minute',
  seconds: SECONDS,
  drill: {
    measure: { label: 'Points won', unit: 'points', better: 'higher' },
    targets: (driven) => targetsOf(situationOf(driven.seed ?? 1), driven),
    situations: {
      prepared: SITUATIONS.map(({ id, title }, i) => ({ id, title, seed: i + 1 })),
      of: situationOf,
      explain: (driven) => explain(situationOf(driven.seed ?? 1), driven),
    },
    createJudge: (options, start, scores) =>
      new LastSecondsJudge(situationOf(options.seed), options, start, scores),
  },
  createSetup: (options) => setUp(situationOf(options.seed).scene, options),
};
