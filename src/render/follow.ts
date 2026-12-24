/** How a camera moves from one value to the next. */
import { clamp, wrapAngle } from '../shared/math';

export const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Between two values, `t` from 0 to 1. */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** A value that follows its goal like a well damped spring: no jerk, no overshoot. */
export class Follow {
  private speed = 0;

  constructor(
    private readonly time: number,
    private value = NaN,
  ) {}

  update(goal: number, dt: number): number {
    if (Number.isNaN(this.value) || dt === Infinity) {
      this.value = goal;
      this.speed = 0;
      return goal;
    }
    const omega = 2 / this.time;
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - goal;
    const temp = (this.speed + omega * change) * dt;
    this.speed = (this.speed - omega * temp) * decay;
    this.value = goal + (change + temp) * decay;
    return this.value;
  }

  /** For angles: takes the short way round. */
  turn(goal: number, dt: number): number {
    const now = Number.isNaN(this.value) ? goal : this.value;
    return this.update(now + wrapAngle(goal - now), dt);
  }
}
