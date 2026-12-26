/**
 * Somebody who drives the ramp run for the first time. It sees everything a quarter of a second late,
 * lets go of all keys to think, and turns in taps. The automatic driver knows how far a robot rolls
 * on; this one finds out, and backs off when it has run into a wall.
 */
import { LEARNER } from '../../control/autopilot';
import type { Action, PlayerInput } from '../../control/types';
import { headingOf, length, wrapAngle } from '../../shared/math';
import type { WorldState } from '../../sim/types';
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

/** Who pushes against a wall for this long backs off for as long, in seconds. */
const STUCK = 0.5;
/** Slower than this the robot stands, in m/s. */
const STANDS = 0.05;

/** Away from the nursery, and back to it. */
const OUT = Math.PI / 2;
const HOME = -Math.PI / 2;

interface Seen {
  readonly z: number;
  readonly heading: number;
  readonly yawRate: number;
}

type Keys = Generator<readonly Action[], void, void>;

export class Beginner implements DrillPilot {
  readonly wantsRescue = false;
  private readonly course: Course;
  /** Drives it to the start line. */
  private readonly loader: DrillPilot;
  private keys: Keys | null = null;
  /** What happened within its reaction time, the oldest moment first. */
  private readonly past: WorldState[] = [];
  private time = 0;
  /** When it moved last. */
  private movedAt = 0;

  constructor(
    options: SessionOptions,
    private readonly wayHome: WayHome,
  ) {
    this.course = courseOf(options.team);
    this.loader = rampRunPilot(options, LEARNER);
  }

  next(state: WorldState): PlayerInput {
    this.time = state.time;
    this.past.push(state);
    if (length(state.robots[0]!.velocity) > STANDS) this.movedAt = state.time;
    while (state.time - this.past[0]!.time > REACTION) this.past.shift();
    if (!this.keys && this.seen.z > this.course.start.from[1]) return this.loader.next(state);
    this.keys ??= this.play();
    return { held: new Set(this.keys.next().value ?? []), pressed: new Set() };
  }

  private *play(): Keys {
    const { start, turn } = this.course;
    while (this.seen.z > turn.from[1]) yield ['forward', ...this.steer(OUT)];
    yield* this.wait(THINKS);
    if (this.wayHome === 'backwards') {
      while (this.seen.z < start.from[1]) yield ['back', ...this.steer(OUT)];
      yield* this.wait(THINKS);
    }
    yield* this.turnTo(HOME);
    this.movedAt = this.time;
    while (this.seen.z < start.from[1]) {
      yield ['forward', ...this.steer(HOME)];
      if (this.time - this.movedAt > STUCK) yield* this.backOff();
    }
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

  private *backOff(): Keys {
    const end = this.time + STUCK;
    while (this.time < end) yield ['back'];
    yield* this.wait(THINKS);
    yield* this.turnTo(HOME);
    this.movedAt = this.time;
  }

  private *wait(seconds: number): Keys {
    const end = this.time + seconds;
    while (this.time < end) yield [];
  }

  /** The robot as it was a moment ago. */
  private get seen(): Seen {
    const { position, rotation, yawRate } = this.past[0]!.robots[0]!;
    return { z: position[2], heading: headingOf(rotation), yawRate };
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
