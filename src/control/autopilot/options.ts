/** How well and how carefully the autopilot plays. */
import { MATCH_SECONDS } from '../../spec/rules';
import { degrees } from '../../spec/units';
import type { Pace } from '../types';
import type { TreePlace } from './places';

/** How carefully an automatic player drives. A robot of an easy level can take more or less care. */
export interface Care {
  /** Room it leaves beside pieces it drives past, in metres. */
  readonly clearance: number;
  /** Steepest angle at which it crosses the bumper, in radians. */
  readonly slant: number;
  /** It drives slowly this close to a target, in metres. A big number means always. */
  readonly slowWithin: number;
  /** It corrects its aim until it is this close, in metres. */
  readonly exact: number;
}

/**
 * `slowly`: it holds the slow key until the whole robot is over, as the display says. `briefly`: it
 * holds the key only while the first wheels go over. `fast`: it never holds it, and takes the risk.
 */
export type OverBumper = 'slowly' | 'briefly' | 'fast';

export interface AutopilotOptions {
  /** The same seed always gives the same mistakes. */
  readonly seed: number;
  /** Largest mistake when aiming, in metres. */
  readonly aim: number;
  /** Seconds it thinks before each key. */
  readonly pause: number;
  /** Length of the match, so that it can stop in time. */
  readonly seconds: number;
  readonly care: Care;
  /** The robot speed. The matches that are measured belong to full pace. */
  readonly pace: Pace;
  /** What it does on the bumper with a load that could fall out there. Missing: it goes slowly. */
  readonly overBumper?: OverBumper;
  /** Where the trees go, one after the other. Missing: into all containers of the team. */
  readonly places?: readonly TreePlace[];
}

export type Accuracy = Pick<AutopilotOptions, 'aim' | 'pause' | 'overBumper'>;
/** Aims exactly and never waits. */
export const EXPERT: Accuracy = { aim: 0, pause: 0 };
/** Aims up to a centimetre off and thinks for half a second before each key. */
export const LEARNER: Accuracy = { aim: 0.01, pause: 0.5 };

export const DEFAULTS: AutopilotOptions = {
  ...EXPERT,
  seed: 1,
  seconds: MATCH_SECONDS,
  care: { clearance: 0.012, slant: degrees(12), slowWithin: 0.02, exact: 0.002 },
  pace: 'full',
};
