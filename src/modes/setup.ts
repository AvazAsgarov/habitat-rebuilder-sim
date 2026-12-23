import { createRandom } from '../shared/random';
import { fillNursery } from '../sim';
import type { WorldSetup } from '../sim/types';
import { START_POSES } from '../spec/field';
import type { SetupOptions } from './types';

/** One robot in its Starting Plot and a freshly filled nursery. */
export const soloSetup = ({ seed, robotId, team }: SetupOptions): WorldSetup => ({
  pieces: fillNursery(createRandom(seed)),
  robots: [{ team, robotId, pose: START_POSES[team] }],
});
