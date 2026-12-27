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
/** Too many carried pieces cost points once they last this long, in seconds. */
export const CARRY_LASTS_SECONDS = 0.25;
/**
 * Too many loose pieces have to lie there for this long, in seconds. A referee has to look over a whole
 * side and count: nobody sees a cone that is a finger's width over the line for half a second.
 */
export const LOOSE_LASTS_SECONDS = 1;
/**
 * A piece rattles, in a hand and on the ground. When one of its contacts is missing for less than this,
 * in seconds, nothing has changed: it is still held, and it still stands where it stood.
 */
export const RATTLE_SECONDS = 0.25;
/** The drivetrain has crossed when it is further over the line than this. */
export const CROSS_TOLERANCE = 0.001;
export const HIT_SPEED = 0.15;
/**
 * The speed of a hit is the highest one in this time before the touch, in seconds. The engine
 * brakes two bodies a few steps before their contact shows up.
 */
export const HIT_LOOK_BACK = 0.1;
/** Two robots bring "about the same" speed when the slower one brings this share of the faster. */
export const HIT_EQUAL_SHARE = 0.8;
/** An encounter of two robots is over after this many seconds without a touch. */
export const HIT_PAUSE = 1;
/**
 * Two robots with this much more room between them than at their last touch are clearly apart, in
 * metres. If one runs into the other or pushes it again, that is a new hit. One crash alone does not
 * bring them so far: in 384 measured ones they bounced at most 9 mm before they touched again, and
 * rolled at most 4 cm apart when the driver let go of the keys.
 */
export const HIT_ROOM = 0.05;
/**
 * Whoever did not start it may push itself free. After this many seconds without a touch it was free
 * to leave, and answers for itself again.
 */
export const FREE_TO_LEAVE = 0.5;
/** A claw that touches the other robot so soon after its order to close has closed on it. */
export const CLAW_CLOSES = 0.5;
/** One robot has pushed the other once it has moved it this far, in metres, in one encounter. */
export const PUSH_DISTANCE = 0.05;
/**
 * A robot whose wheels do nothing is pushed along when it is faster than this, in m/s. The swing of its
 * own arm moves it at most half as fast, 0.026 m/s with all robots.
 */
export const PUSHED_SPEED = 0.05;
/** Who moves a robot is judged over about this time, in seconds. */
export const LATELY = 1;
/**
 * A robot that nobody drives or pushes any more rolls on for at most this long, in seconds. From full
 * speed our robots need 0.47 s to stop.
 */
export const ROLLS_ON = 0.5;
/**
 * A little more than the drive of our robots reaches on the mat, in m/s and radians per second. Down from
 * the bumper they are faster for a moment, up to 1.67 m/s. That blames nobody: orders only have to
 * explain half of the way. tests/speeds.test.ts drives them down and asks the referee.
 */
export const FULL_SPEED = 1.5;
export const FULL_TURN = 6.5;
/** A crossing is over when the robot has left and is this far back from its deepest point. */
export const CROSS_BACK = 0.1;
/** Seconds that a robot has to drive back after something else moved it over the border. */
export const CROSS_WAY_BACK = 2;
/** If its front axle goes this much deeper instead, in metres, the crossing is its own. */
export const CROSS_DEEPER = 0.05;
