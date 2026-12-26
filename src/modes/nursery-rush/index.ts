import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import { starTargets } from '../star-targets';
import type { ModeDefinition } from '../types';
import { NurseryRushJudge } from './judge';

const measured = starTargets('nursery-rush', 'lower', 0.1);

export const nurseryRush: ModeDefinition = {
  id: 'nursery-rush',
  title: 'Nursery rush',
  group: 'train',
  summary: 'A tree\u2019s pieces, before the bot',
  teaches: 'Picking the right pieces fast and bringing them home',
  // Long before that, one of the two has a set. The clock is for two robots that are stuck.
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  drill: {
    measure: { label: 'Time', unit: 's', better: 'lower' },
    // Whoever is first has done what the drill asks for. The time earns the other two.
    firstStar: 'Beat the rival',
    targets: (driven) => {
      const [, two, three] = measured(driven);
      return [Infinity, two, three];
    },
    createJudge: (options) => new NurseryRushJudge(options),
  },
  createSetup: duelSetup,
};
