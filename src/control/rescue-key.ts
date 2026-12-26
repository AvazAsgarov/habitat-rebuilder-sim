/** Of two people each has a key for a rescue among all the others, so a slip onto it is easy. */

/** The key has to be held for so long. Whoever lets go earlier pays nothing. */
export const RESCUE_HOLD_SECONDS = 0.5;
/** A tap was meant as something. The words that explain the key stay long enough to be read. */
const SHOWN_SECONDS = 1.5;

/** Decides when a held key means it. It counts steps, so the same keys give the same match. */
export class RescueKey {
  /**
   * Steps for which the key has been down. Endless for a key that went down when it could mean
   * nothing: before the start, during a rescue, or in a past that the players have left.
   */
  private held = Infinity;
  /** Steps for which the display still explains the key. */
  private shown = 0;

  /** The match goes on from another moment. Whoever wants a rescue now presses the key again. */
  forget(): void {
    this.held = Infinity;
    this.shown = 0;
  }

  /** The key is down, or it was tapped a moment ago, and that is not enough for a rescue. */
  get isTooShort(): boolean {
    return this.shown > 0;
  }

  /** True once for every time that the key was held long enough. `canDrive`: no rescue is going on. */
  update(isDown: boolean, canDrive: boolean, dt: number): boolean {
    const enough = Math.round(RESCUE_HOLD_SECONDS / dt);
    if (!isDown) this.held = 0;
    else this.held = canDrive ? this.held + 1 : Infinity;
    if (this.held >= enough) this.shown = 0;
    else if (isDown) this.shown = Math.round(SHOWN_SECONDS / dt);
    else if (this.shown > 0) this.shown -= 1;
    return this.held === enough;
  }
}
