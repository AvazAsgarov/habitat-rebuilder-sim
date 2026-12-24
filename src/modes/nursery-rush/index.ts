import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { NurseryRushJudge } from './judge';

export const nurseryRush: ModeDefinition = {
  id: 'nursery-rush',
  title: 'Nursery rush',
  summary: 'The pieces of a tree, before the rival has them',
  teaches: 'Picking the right pieces fast and bringing them home',
  // Long before that, one of the two has a set. The clock is for two robots that are stuck.
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  drill: {
    measure: { label: 'Time', unit: 's', better: 'lower' },
    targets: starTargets('nursery-rush', 'lower', 0.1),
    createJudge: (options) => new NurseryRushJudge(options),
  },
  createSetup: duelSetup,
};
