/**
 * Where the referee draws its lines. The official numbers are in src/spec/rules.ts; these are the
 * simulator's own, explained in docs/design/simulator-design.md under "The referee".
 */
import { degrees } from '../spec/units';

export const UPRIGHT_WITHIN = degrees(10);
/** A piece stands on a block when the lowest point of its base is this close to the block's top. */
export const STACK_GAP = 0.003;
/**
 * A piece in the closed hand is nearer to the middle between the fingers than this, seen from above.
 * The pads reach 21 mm to each side of that middle, so a piece they touch from outside is farther.
 */
export const BETWEEN_FINGERS = 0.02;
/** Too many carried or loose pieces cost points once they last this long, in seconds. */
export const LASTS_SECONDS = 0.25;
/** The drivetrain has crossed when it is further over the line than this. */
export const CROSS_TOLERANCE = 0.001;
export const HIT_SPEED = 0.15;
/**
 * The speed of a hit is the highest one in this time before the touch, in seconds. The engine
 * brakes two bodies a few steps before their contact shows up.
 */
export const HIT_LOOK_BACK = 0.1;
/** Seconds without contact until the next hit counts. */
export const HIT_PAUSE = 1;
/** One robot has pushed the other once it has moved it this far, in metres, in one encounter. */
export const PUSH_DISTANCE = 0.05;
/** Slower than this, in m/s, two touching robots only tremble. */
export const PUSH_SPEED = 0.02;
/** A pushed robot rolls on. What happens to it this long after the push is still not its fault. */
export const PUSH_LASTS = 0.25;
/** Two robots bring "about the same" speed when the slower one brings this share of the faster. */
export const HIT_EQUAL_SHARE = 0.8;
