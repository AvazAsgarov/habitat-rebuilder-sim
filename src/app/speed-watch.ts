/** Decides when a player should read one line about a slow picture: rarely, and never at the end. */

/** Pictures per second. Between this and 40 driving is still fine. */
const SLOW = 36;
/** Seconds. The picture may stumble at the start and while the quality goes down by itself. */
const LASTING = 8;
const SHOWN = 12;
/** Milliseconds without a picture, for example in the pause menu. Then the count starts again. */
const BREAK = 1500;
/** The last seconds of a match belong to the match. */
const QUIET = 30;

export class SpeedWatch {
  private slowSince: number | null = null;
  private shownSince: number | null = null;
  private lastMs = 0;

  /** A new match: the line may come again, once. */
  start(): void {
    this.slowSince = null;
    this.shownSince = null;
  }

  /** Call it with every picture of a running match. True while the line belongs on the screen. */
  update(fps: number, remaining: number | null, nowMs: number): boolean {
    if (nowMs - this.lastMs > BREAK) this.slowSince = null;
    this.lastMs = nowMs;
    if (remaining !== null && remaining <= QUIET) return false;
    if (this.shownSince !== null) return nowMs - this.shownSince < SHOWN * 1000;
    if (fps >= SLOW) this.slowSince = null;
    else this.slowSince ??= nowMs;
    if (this.slowSince === null || nowMs - this.slowSince < LASTING * 1000) return false;
    this.shownSince = nowMs;
    return true;
  }
}
