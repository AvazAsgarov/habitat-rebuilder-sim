/**
 * Turns passing time into physics steps. Steps always have the same length, so a slow picture never
 * changes the physics. After a long gap the match runs late instead of jumping ahead.
 */
export class Pacer {
  private lastMs: number | null = null;
  private debt = 0;

  constructor(
    private readonly rate: number,
    /** Longest time, in seconds, that is caught up at once. */
    private readonly maxDebt = 0.1,
  ) {}

  /** Number of steps due now. The first call after a reset only starts the clock. */
  due(nowMs: number): number {
    const elapsed = this.lastMs === null ? 0 : Math.max(0, nowMs - this.lastMs) / 1000;
    this.lastMs = nowMs;
    this.debt = Math.min(this.debt + elapsed, this.maxDebt);
    // The small margin keeps 1/60 s from giving 1 step now and 3 the next time.
    const steps = Math.floor(this.debt * this.rate + 1e-6);
    this.debt = Math.max(0, this.debt - steps / this.rate);
    return steps;
  }

  reset(): void {
    this.lastMs = null;
    this.debt = 0;
  }
}
