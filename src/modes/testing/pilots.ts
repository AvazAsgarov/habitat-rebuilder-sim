/** An automatic driver for every drill, for the tests and for `npm run measure`. */
import type { Skill } from '../../control/autopilot';
import { situationOf } from '../last-seconds';
import { followPlan } from '../last-seconds/pilot';
import { nurseryRushPilot } from '../nursery-rush/pilot';
import { precisionPilot } from '../precision/pilot';
import { rampRunPilot } from '../ramp-run/pilot';
import type { SessionOptions } from '../types';
import type { DrillPilot } from './play-drill';

export const PILOTS: Readonly<
  Record<string, (options: SessionOptions, skill: Skill) => DrillPilot>
> = {
  precision: precisionPilot,
  'ramp-run': rampRunPilot,
  'nursery-rush': nurseryRushPilot,
  'last-seconds': (options, skill) =>
    followPlan(situationOf(options.seed).choices[0].plan, options, skill, options.seed),
};
