/**
 * What a driver and an operator call to each other. Each call lets the other one do something that
 * would go wrong a moment earlier: a robot that leaves too soon tears the piece out of the claw.
 */
import type { SessionStatus } from '../../modes/types';
import { BUMPER, CONTAINER, CONTAINER_SPOTS } from '../../spec/field';
import { MAX_CARRIED } from '../../spec/rules';

export type Job = 'driver' | 'operator';

export const JOB_NAMES: Record<Job, string> = { driver: 'Driver', operator: 'Operator' };

export type CallId = 'stop' | 'got-it' | 'bumper' | 'in-place' | 'free';

export interface Call {
  readonly by: Job;
  readonly word: string;
  /** What the other one does now, and not a moment earlier. */
  readonly then: string;
}

/** In the order of one trip. */
export const CALLS: Readonly<Record<CallId, Call>> = {
  stop: { by: 'operator', word: 'Stop!', then: 'stand still' },
  'got-it': { by: 'operator', word: 'Got it!', then: 'drive off' },
  bumper: { by: 'driver', word: 'Bumper!', then: 'arm up' },
  'in-place': { by: 'driver', word: 'In place!', then: 'go down, let go' },
  free: { by: 'operator', word: 'Free!', then: 'back away' },
};

/** Seconds for which a new piece in the hand is the news. */
const NEWS_SECONDS = 3;
/** Metres in front of the bumper at which the hand has to be up. */
const BEFORE_BUMPER = 0.8;
/** Metres round a container in which the robot comes to its place. */
const AT_CONTAINER = 0.45;

/** Tells which call comes next, from where the hand is and what is in it. One for each match. */
export class CallWatch {
  /** What was in the hand when it was asked last. Null at the first time: nobody saw it come. */
  private carrying: number | null = null;
  private asked = 0;
  private since = -Infinity;

  now({ phase, robot, elapsed }: Pick<SessionStatus, 'phase' | 'robot' | 'elapsed'>): Call | null {
    const { carrying, isHandOpening, toolPoint, rescueIn, team } = robot;
    if (elapsed < this.asked) this.forget();
    if (this.carrying !== null && carrying > this.carrying) this.since = elapsed;
    this.carrying = carrying;
    this.asked = elapsed;
    if (phase !== 'running' || rescueIn !== null) return null;
    const [x, , z] = toolPoint;
    const isAtContainer = CONTAINER_SPOTS.some(
      ({ position, team: owner }) =>
        owner === team &&
        Math.abs(x - position[0]) < CONTAINER.topLength / 2 &&
        Math.abs(z - position[2]) < AT_CONTAINER,
    );
    // The driver may leave only when the fingers have let go and stand still.
    const isFree = carrying === 0 && !isHandOpening;
    if (isAtContainer) return isFree ? CALLS.free : CALLS['in-place'];
    const toBumper = z - BUMPER.centerZ;
    // On the way to the containers and back nobody has to say anything.
    if (toBumper < 0) return null;
    if (carrying === 0) return CALLS.stop;
    if (elapsed - this.since < NEWS_SECONDS) return CALLS['got-it'];
    if (toBumper < BEFORE_BUMPER) return CALLS.bumper;
    return carrying < MAX_CARRIED ? CALLS.stop : null;
  }

  /** The two went back in time. What came into the hand since then never did. */
  private forget(): void {
    this.carrying = null;
    this.since = -Infinity;
  }
}
