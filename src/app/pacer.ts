/**
 * Turns passing time into physics steps. Steps always have the same length, so a slow picture never
 * changes the physics. After a long gap the match runs late instead of jumping ahead.
 *
 * A computer that needs more time for a step than the step lasts can never catch up. It gets small
 * portions, so that the match runs slowly but evenly and still listens to the keys.
 */

/** The physics may work this long, in milliseconds, before it answers. Keys wait as long. */
const PORTION_MS = 1000 / 30;
/** Newer measurements of the cost of a step count this much. */
const NEWEST = 0.2;
/** The match runs slowly when it loses this share of the time, measured over some seconds. */
const SLOW_SHARE = 0.1;
/** It does until it loses less than this, so that a note about it does not come and go. */
const QUICK_SHARE = 0.03;
const SLOW_SECONDS = 2;

export class Pacer {
  private lastMs: number | null = null;
  private debt = 0;
  /** What one step costs on this computer, in milliseconds. */
  private stepMs = 0;
  private watched = 0;
  private lost = 0;
  /** The match has run clearly slower than the clock on the wall for a while. */
  isSlow = false;

  constructor(
    private readonly rate: number,
    /** Longest time, in seconds, that is caught up. The rest is lost. */
    private readonly maxDebt = 0.1,
  ) {}

  /** Number of steps to take now. The first call after a reset only starts the clock. */
  due(nowMs: number): number {
    const elapsed = this.passed(nowMs);
    this.lastMs = nowMs;
    const owed = this.debt + elapsed;
    this.debt = Math.min(owed, this.maxDebt);
    this.watch(elapsed, owed - this.debt);
    const portion = Math.max(1, Math.floor(PORTION_MS / this.stepMs));
    const steps = Math.min(this.stepsIn(this.debt), portion);
    this.debt = Math.max(0, this.debt - steps / this.rate);
    return steps;
  }

  /** Tells how long the last steps took, in milliseconds. */
  took(steps: number, ms: number): void {
    if (steps === 0) return;
    const cost = ms / steps;
    this.stepMs = this.stepMs === 0 ? cost : this.stepMs + (cost - this.stepMs) * NEWEST;
  }

  /**
   * More steps are due already, so there is no reason to wait for the next input. The time that the
   * last steps took counts as well.
   */
  isBehind(nowMs: number): boolean {
    return this.stepsIn(this.debt + this.passed(nowMs)) > 0;
  }

  /** Forgets the time that has passed, but not how fast this computer is. */
  reset(): void {
    this.lastMs = null;
    this.debt = 0;
    this.watched = 0;
    this.lost = 0;
  }

  /** Seconds since the last steps. */
  private passed(nowMs: number): number {
    return this.lastMs === null ? 0 : Math.max(0, nowMs - this.lastMs) / 1000;
  }

  private stepsIn(seconds: number): number {
    // The small margin keeps 1/60 s from giving 1 step now and 3 the next time.
    return Math.floor(seconds * this.rate + 1e-6);
  }

  private watch(elapsed: number, lost: number): void {
    this.watched += elapsed;
    this.lost += lost;
    if (this.watched < SLOW_SECONDS) return;
    this.isSlow = this.lost > this.watched * (this.isSlow ? QUICK_SHARE : SLOW_SHARE);
    this.watched = 0;
    this.lost = 0;
  }
}
