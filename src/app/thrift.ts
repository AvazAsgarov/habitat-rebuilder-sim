/** On a slow computer the page draws every second picture only, so that more of it is left for the match. */

/** Seconds that a match has to run late without a break. A hiccup does not make a slow computer. */
const LASTING = 4;
/** From then on there are at least so many milliseconds between two pictures. */
const APART = 25;

/** One for each match: the next one begins with all pictures again. */
export class Thrift {
  private lateSince: number | null = null;
  private isOn = false;
  private drawnMs = -Infinity;

  /** Call it with all news of a match. What it has begun stays, or the picture would flip back and forth. */
  hear(isLate: boolean, nowMs: number): void {
    this.lateSince = isLate ? (this.lateSince ?? nowMs) : null;
    if (this.lateSince !== null && nowMs - this.lateSince >= LASTING * 1000) this.isOn = true;
  }

  /** Whether this picture is left out. */
  skips(nowMs: number): boolean {
    if (this.isOn && nowMs - this.drawnMs < APART) return true;
    this.drawnMs = nowMs;
    return false;
  }
}
