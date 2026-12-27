/** An automatic driver for every drill, for the tests and for `npm run measure`. */
import type { Accuracy } from '../../control/autopilot';
import { situationOf } from '../last-seconds';
import { followPlan } from '../last-seconds/pilot';
import { nurseryRushPilot } from '../nursery-rush/pilot';
import { precisionPilot } from '../precision/pilot';
import { rampRunPilot } from '../ramp-run/pilot';
import type { SessionOptions } from '../types';
import type { DrillPilot } from './play-drill';

export const PILOTS: Readonly<
  Record<string, (options: SessionOptions, accuracy: Accuracy) => DrillPilot>
> = {
  precision: precisionPilot,
  'ramp-run': rampRunPilot,
  'nursery-rush': nurseryRushPilot,
  'last-seconds': (options, accuracy) =>
    followPlan(situationOf(options.seed).choices[0].plan, options, accuracy, options.seed),
};
