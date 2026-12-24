/**
 * What an automatic driver reached with each robot. `npm run measure` plays the matches and writes
 * the numbers; nobody types them in. It drives by the robot's own recipe, with the keys that a
 * student has.
 */
import data from './measured.json';

/** Average of several 3-minute solo matches on the easy level, with trees worth 140 points. */
export interface MatchAverage {
  readonly points: number;
  readonly trees: number;
  /** Points of the worst and of the best of these matches. */
  readonly lowest: number;
  readonly highest: number;
}

export interface RobotMeasurement {
  readonly robotId: string;
  /** Aims exactly and never waits. */
  readonly expert: MatchAverage;
  /** Aims up to a centimetre off and thinks for half a second before each key. */
  readonly learner: MatchAverage;
  /** Expert, from leaving the containers to the finished tree. */
  readonly secondsPerTree: number;
  /** Expert, ways to the containers with a load, repeated ones included. */
  readonly tripsPerTree: number;
  /** Expert, claw and arm keys for one tree, without driving. */
  readonly keysPerTree: number;
  /**
   * How far beside a piece the hand may come down in any direction, in millimetres, so that the
   * robot still picks it up and keeps what it already holds. The most delicate pickup counts.
   */
  readonly allowedMissMm: number;
}

export const MEASURED: readonly RobotMeasurement[] = data;

export const measuredOf = (robotId: string): RobotMeasurement | undefined =>
  MEASURED.find((entry) => entry.robotId === robotId);
