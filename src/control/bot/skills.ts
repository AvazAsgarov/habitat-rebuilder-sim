/** What makes one level better than another. All levels have the same robot, keys and rules. */
import { degrees } from '../../spec/units';
import type { Care } from '../autopilot/options';
import type { BotSkill } from './types';

export interface SkillLevel {
  /** Largest mistake when aiming, in metres. */
  readonly aim: number;
  /** Seconds it thinks before each key and each new way. */
  readonly pause: number;
  /** Seconds until it notices that something has changed, such as a piece that is gone. */
  readonly notices: number;
  /** It lets go of the key when the robot drives faster than this, in m/s. */
  readonly speed: number;
  readonly care: Care;
}

/** Chosen by measuring whole matches of every level with every robot. */
export const SKILLS: Readonly<Record<BotSkill, SkillLevel>> = {
  rookie: {
    aim: 0.015,
    pause: 1.6,
    notices: 1,
    speed: 0.35,
    care: { clearance: 0.012, slant: degrees(20), slowWithin: 0.1, exact: 0.004 },
  },
  regular: {
    aim: 0.007,
    pause: 0.35,
    notices: 0.6,
    speed: 0.9,
    care: { clearance: 0.012, slant: degrees(20), slowWithin: 0.05, exact: 0.003 },
  },
  champion: {
    aim: 0,
    pause: 0,
    notices: 0.25,
    speed: 2,
    care: { clearance: 0.012, slant: degrees(20), slowWithin: 0.02, exact: 0.002 },
  },
};
