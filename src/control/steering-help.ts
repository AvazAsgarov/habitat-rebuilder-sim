import { clamp, headingOf, wrapAngle, type Quat } from '../shared/math';
import { degrees } from '../spec/units';

const REACH = degrees(8);
/** Closer than this counts as straight, so that the motors can rest. */
const STRAIGHT = degrees(0.5);
/**
 * Chosen by measuring many values: weaker, and the wheels do not slip sideways, so the robot only
 * gets slower; stronger, and it swings past the target.
 */
const GENTLE = 0.5;
/** Turn command per radian of error, so that the help eases off over the last three degrees. */
const STRENGTH = 10;

const QUARTER = Math.PI / 2;

/** A gentle turn to the nearest quarter turn when the robot almost points there, otherwise 0. */
export function steeringHelp(rotation: Quat): number {
  const heading = headingOf(rotation);
  const error = wrapAngle(Math.round(heading / QUARTER) * QUARTER - heading);
  if (Math.abs(error) > REACH || Math.abs(error) < STRAIGHT) return 0;
  return clamp(error * STRENGTH, -GENTLE, GENTLE);
}
