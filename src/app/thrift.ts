/** On a slow computer the page draws every second picture only, so that more of it is left for the match. */

/** Seconds that a match has to run late without a break. A hiccup does not make a slow computer. */
const LASTING = 4;
/** From then on there are at least so many milliseconds between two pictures. */
const APART = 25;
/** Seconds without a delay before all pictures come again. Perhaps the computer was only busy. */
const FIRST_PATIENCE = 15;

/** One for each match: the next one begins with all pictures again. */
export class Thrift {
  /** Every second picture is left out now. */
  isOn = false;
  private wasLate = false;
  private sinceMs = 0;
  private patience = FIRST_PATIENCE;
  private drawnMs = -Infinity;

  /**
   * Call it with all news of a match. A weak computer keeps up only while pictures are left out. So
   * each time it takes twice as long until it has to try all of them again.
   */
  hear(isLate: boolean, nowMs: number): void {
    if (isLate !== this.wasLate) this.sinceMs = nowMs;
    this.wasLate = isLate;
    const seconds = (nowMs - this.sinceMs) / 1000;
    if (isLate && seconds >= LASTING) this.isOn = true;
    if (isLate || !this.isOn || seconds < this.patience) return;
    this.isOn = false;
    this.patience *= 2;
  }

  /** Whether this picture is left out. */
  skips(nowMs: number): boolean {
    if (this.isOn && nowMs - this.drawnMs < APART) return true;
    this.drawnMs = nowMs;
    return false;
  }
}
