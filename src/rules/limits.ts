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
/**
 * A robot that nobody drives or pushes any more rolls on for at most this long, in seconds. From full
 * speed our robots need 0.47 s to stop.
 */
export const ROLLS_ON = 0.5;
/** The most that the drive of our robots can do, measured and rounded up: m/s and radians per second. */
export const FULL_SPEED = 1.5;
export const FULL_TURN = 6.5;
/** Seconds to full speed at the best. Our tyres cannot push harder than that. */
export const SPEEDS_UP = 0.12;
/** A robot turns about its front axle, which is 14 cm from its middle. In metres. */
export const TURNS_ABOUT = 0.14;
/** A crossing is over when the whole drivetrain is this far away from the line. */
export const CROSS_LEFT = 0.02;
/** Seconds that a robot has to drive back after the other one moved it over the border. */
export const CROSS_WAY_BACK = 2;
/** If its front axle goes this much deeper instead, in metres, the crossing is its own. */
export const CROSS_DEEPER = 0.05;
/** Two robots bring "about the same" speed when the slower one brings this share of the faster. */
export const HIT_EQUAL_SHARE = 0.8;
