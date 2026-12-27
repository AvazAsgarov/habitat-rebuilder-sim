/**
 * Somebody who drives the ramp run for the first time. It sees everything a quarter of a second late,
 * lets go of all keys to think, turns in taps, and backs off when a wall stops it. It holds the slow
 * key over the bumper when the display asks for it. The automatic driver knows how far a robot rolls
 * on; this one finds out.
 */
import { LEARNER } from '../../control/autopilot';
import { needsSlowKey } from '../../control/slow-bumper';
import type { Action, PlayerInput } from '../../control/types';
import { getRobot } from '../../robots';
import { headingOf, length, wrapAngle } from '../../shared/math';
import type { WorldState } from '../../sim/types';
import { BUMPER } from '../../spec/field';
import { degrees } from '../../spec/units';
import { courseOf, type Course } from '../ramp-run/course';
import { rampRunPilot } from '../ramp-run/pilot';
import type { SessionOptions } from '../types';
import type { DrillPilot } from './play-drill';

/** It turns round behind the line to one side, or it comes home backwards and turns there. */
export type WayHome = 'left' | 'right' | 'backwards';

/** Seconds until it sees what happened, and for a decision. */
const REACTION = 0.25;
const THINKS = 0.4;
/** Seconds of the first tap. When the robot does not move, the next one is longer. */
const TAP = 0.08;
const STRAIGHT = degrees(5);
/** From here on it holds the key down instead of tapping. */
const FAR = degrees(60);
/** When it has stood still for this many seconds, a wall is in the way. Then it backs off for a moment. */
const PATIENCE = 1;
const BACKS_OFF = 0.5;
const STANDS = 0.05;
/** So near the middle of the bumper, in metres, some part of the robot is over it, or will be soon. */
const OVER_BUMPER = 0.45;

/** Away from the nursery, and back to it. */
const OUT = Math.PI / 2;
const HOME = -Math.PI / 2;

interface Seen {
  readonly z: number;
  readonly heading: number;
  readonly yawRate: number;
  readonly speed: number;
}

type Keys = Generator<readonly Action[], void, void>;

export class Beginner implements DrillPilot {
  readonly wantsRescue = false;
  private readonly course: Course;
  /** Drives it to the start line. */
  private readonly loader: DrillPilot;
  private readonly isCareful: boolean;
  private keys: Keys | null = null;
  /** What happened within its reaction time, the oldest moment first. */
  private readonly past: WorldState[] = [];
  private time = 0;

  constructor(
    options: SessionOptions,
    private readonly wayHome: WayHome,
  ) {
    const { robotId, team, pace = 'full' } = options;
    this.course = courseOf(team);
    this.loader = rampRunPilot(options, LEARNER);
    const robot = getRobot(robotId);
    this.isCareful = needsSlowKey(robot, robot.capacity, pace);
  }

  next(state: WorldState): PlayerInput {
    this.time = state.time;
    this.past.push(state);
    while (state.time - this.past[0]!.time > REACTION) this.past.shift();
    if (!this.keys && this.seen.z > this.course.start.from[1]) return this.loader.next(state);
    this.keys ??= this.play();
    return { held: new Set(this.keys.next().value ?? []), pressed: new Set() };
  }

  private *play(): Keys {
    const { start, turn } = this.course;
    yield* this.drive('forward', OUT, () => this.seen.z <= turn.from[1]);
    yield* this.wait(THINKS);
    if (this.wayHome === 'backwards') {
      yield* this.drive('back', OUT, () => this.seen.z >= start.from[1]);
      yield* this.wait(THINKS);
    }
    yield* this.turnTo(HOME);
    yield* this.drive('forward', HOME, () => this.seen.z >= start.from[1]);
  }

  private *drive(key: 'forward' | 'back', heading: number, isThere: () => boolean): Keys {
    let moved = this.time;
    while (!isThere()) {
      if (this.seen.speed > STANDS) moved = this.time;
      if (this.time - moved < PATIENCE) {
        yield [key, ...this.steer(heading), ...this.slowly()];
        continue;
      }
      const end = this.time + BACKS_OFF;
      while (this.time < end) yield [key === 'forward' ? 'back' : 'forward'];
      yield* this.wait(THINKS);
      moved = this.time;
    }
  }

  private slowly(): Action[] {
    const isOver = Math.abs(this.seen.z - BUMPER.centerZ) < OVER_BUMPER;
    return this.isCareful && isOver ? ['slow'] : [];
  }

  /** Holds the key for the long way, and taps for the rest. */
  private *turnTo(heading: number): Keys {
    let tap = TAP;
    for (;;) {
      const error = this.errorTo(heading);
      if (Math.abs(error) < STRAIGHT) return;
      const key = error > 0 ? 'left' : 'right';
      if (Math.abs(error) > FAR) {
        // Half a turn is as long to both sides, so the first decision stands.
        yield [this.wayHome === 'backwards' ? key : this.wayHome];
        continue;
      }
      const end = this.time + tap;
      while (this.time < end) yield [key];
      yield* this.wait(REACTION);
      const moved = Math.abs(wrapAngle(error - this.errorTo(heading)));
      tap = moved < STRAIGHT ? tap + TAP : TAP;
    }
  }

  private *wait(seconds: number): Keys {
    const end = this.time + seconds;
    while (this.time < end) yield [];
  }

  /** The robot as it was a moment ago. */
  private get seen(): Seen {
    const { position, rotation, yawRate, velocity } = this.past[0]!.robots[0]!;
    const speed = length(velocity);
    return { z: position[2], heading: headingOf(rotation), yawRate, speed };
  }

  /** How far the robot has to turn, to the left when positive. It feels that a turn goes on. */
  private errorTo(heading: number): number {
    const { heading: now, yawRate } = this.seen;
    return wrapAngle(heading - now - yawRate * REACTION);
  }

  private steer(heading: number): Action[] {
    const error = this.errorTo(heading);
    if (Math.abs(error) < STRAIGHT) return [];
    return [error > 0 ? 'left' : 'right'];
  }
}
