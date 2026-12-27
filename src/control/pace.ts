/** The three speeds of a robot: how much power each allows, and how softly it starts and stops. */
import { clamp } from '../shared/math';
import type { Pace } from './types';

/** The next speed on the way from standing to `most`. */
type Start = (speed: number, most: number, dt: number) => number;

/** Seconds from standing to full speed, and back, so that held pieces do not fly off. */
export const RAMP_SECONDS = 0.25;

/** The same step in every moment. */
export const steady =
  (seconds: number): Start =>
  (speed, most, dt) =>
    speed + (most * dt) / seconds;

/** Begins with `first` at once and then grows by the same share in every moment. */
const gentle =
  (first: number, seconds: number): Start =>
  (speed, most, dt) =>
    Math.max(first, speed * (most / first) ** (dt / seconds));

export interface Pacing {
  /** Most power for driving and for turning. */
  readonly drive: number;
  readonly turn: number;
  readonly driveStart: Start;
  readonly turnStart: Start;
  /** Seconds from the most power to none after the key is let go. */
  readonly driveStop: number;
  readonly turnStop: number;
  /** Turns the motors against a turn that should be over. */
  readonly brakesTurns: boolean;
  /** Turns a robot on the bumper until it looks across. */
  readonly squaresUp: boolean;
}

/**
 * A key is only on or off, where a real driver has a stick. The two gentle paces make up for that;
 * the motors stay the same. The reason for every number is in docs/design/physics-notes.md. The
 * automatic driver plays at full pace, and its routes depend on those numbers.
 */
export const PACINGS: Record<Pace, Pacing> = {
  calm: {
    drive: 0.6,
    turn: 0.22,
    driveStart: gentle(0.09, 0.5),
    turnStart: gentle(0.22, 0.5),
    driveStop: 0.12,
    turnStop: 0.05,
    brakesTurns: true,
    squaresUp: true,
  },
  normal: {
    drive: 1,
    turn: 0.33,
    driveStart: gentle(0.09, 0.47),
    turnStart: gentle(0.22, 0.5),
    driveStop: 0.15,
    turnStop: 0.05,
    brakesTurns: true,
    squaresUp: true,
  },
  full: {
    drive: 1,
    turn: 0.5,
    driveStart: steady(RAMP_SECONDS),
    turnStart: steady(RAMP_SECONDS),
    driveStop: RAMP_SECONDS,
    turnStop: RAMP_SECONDS,
    brakesTurns: false,
    squaresUp: false,
  },
};

/** A speed that changes softly. */
export class Ramp {
  private value = 0;

  constructor(
    private readonly most = 1,
    private readonly start: Start = steady(RAMP_SECONDS),
    private readonly stopSeconds = RAMP_SECONDS,
  ) {}

  save(): number {
    return this.value;
  }

  restore(value: number): void {
    this.value = value;
  }

  /** Slowing down is always as quick as from the most speed. */
  towards(target: number, dt: number, most = this.most, start = this.start): number {
    const now = Math.abs(this.value);
    const goal = Math.abs(target);
    if (target * this.value >= 0 && goal > now) {
      this.value = Math.sign(target) * Math.min(goal, start(now, most, dt));
    } else {
      const step = (this.most * dt) / this.stopSeconds;
      this.value += clamp(target - this.value, -step, step);
    }
    return this.value;
  }
}
