/** An automatic driver for every drill, for the tests and for `npm run measure`. */
import type { Skill } from '../../control/autopilot';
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
};
