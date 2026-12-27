/** A way that a driver has in mind: one leg after the other, with the time that they take. */
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { BEND, headingOn, type Leg } from '../autopilot/driving';
import { driveSeconds, SPEED, turnSeconds } from '../autopilot/ground';
import type { Stand } from '../autopilot/player';

export interface Step {
  readonly before: Step | null;
  /** The leg that ends here; null at the start. */
  readonly leg: Leg | null;
  readonly end: Stand;
  /** Seconds from the start, if nothing is in the way. */
  readonly seconds: number;
  /** Seconds with everything that goes wrong on the way, once somebody has looked. */
  cost: number | null;
  /** Where a robot that comes after this one is by then. */
  hunter: Stand | null;
}

/** The direction from the middle of the field to the own side, along x. */
export const towards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

export const pointAhead = ({ x, z, heading }: Stand, way: number): Vec2 => [
  x + way * Math.cos(heading),
  z - way * Math.sin(heading),
];

export interface Timing {
  readonly end: Stand;
  /** Radians to turn on the spot before the drive, zero when it steers into the leg. */
  readonly angle: number;
  readonly turning: number;
  readonly driving: number;
}

export function timingOf(from: Stand, leg: Leg, before: Leg | null): Timing {
  const heading = headingOn(from, leg);
  const angle = wrapAngle(heading - from.heading);
  const way = Math.hypot(leg.to[0] - from.x, leg.to[1] - from.z);
  const flows = before?.backwards === leg.backwards && Math.abs(angle) < BEND;
  return {
    end: { x: leg.to[0], z: leg.to[1], heading },
    angle: flows ? 0 : angle,
    turning: flows ? 0 : turnSeconds(angle),
    driving: flows ? way / SPEED : driveSeconds(way),
  };
}

export const startAt = (end: Stand, hunter: Stand | null = null): Step => ({
  before: null,
  leg: null,
  end,
  seconds: 0,
  cost: 0,
  hunter,
});

export function longer(before: Step, leg: Leg): Step {
  const { end, turning, driving } = timingOf(before.end, leg, before.leg);
  const seconds = before.seconds + turning + driving;
  return { before, leg, end, seconds, cost: null, hunter: null };
}

/** Straight ahead, or back when it is negative. */
export const straight = (from: Step, way: number): Step =>
  longer(from, { to: pointAhead(from.end, way), backwards: way < 0 });

export const legsOf = ({ before, leg }: Step): Leg[] =>
  before && leg ? [...legsOf(before), leg] : [];
