/**
 * What an automatic driver reached with each robot. `npm run measure` plays the matches and writes
 * the numbers; nobody types them in.
 */
import data from './measured.json';

/** Average of several 3-minute solo matches on the easy level. */
export interface MatchAverage {
  readonly points: number;
  readonly trees: number;
}

export interface RobotMeasurement {
  readonly robotId: string;
  /** Aims exactly and never waits. */
  readonly expert: MatchAverage;
  /** Aims up to a centimetre off and thinks for half a second before each key. */
  readonly learner: MatchAverage;
  /** Expert, from leaving the containers to the finished tree. */
  readonly secondsPerTree: number;
  readonly tripsPerTree: number;
  /** Claw and arm keys for one tree, without driving. */
  readonly keysPerTree: number;
  /** How far beside a block the claw may come down and still pick it up, in millimetres. */
  readonly allowedMissMm: number;
}

export const MEASURED: readonly RobotMeasurement[] = data;

export const measuredOf = (robotId: string): RobotMeasurement | undefined =>
  MEASURED.find((entry) => entry.robotId === robotId);
