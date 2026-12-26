/** Of two people each has a key for a rescue among all the others, so a slip onto it is easy. */

/** The key has to be held for so long. Whoever lets go earlier pays nothing. */
export const RESCUE_HOLD_SECONDS = 0.5;
/** A tap was meant as something. The words that explain the key stay long enough to be read. */
const SHOWN_SECONDS = 1.5;

export interface RescueKeyMemory {
  readonly held: number;
  readonly shown: number;
}

/** Decides when a held key means it. It counts steps, so the same keys give the same match. */
export class RescueKey {
  /** Steps for which the key has been down. */
  private held = 0;
  /** Steps for which the display still explains the key. */
  private shown = 0;

  save(): RescueKeyMemory {
    return { held: this.held, shown: this.shown };
  }

  restore({ held, shown }: RescueKeyMemory): void {
    this.held = held;
    this.shown = shown;
  }

  /** The key is down, or it was tapped a moment ago, and that is not enough for a rescue. */
  get isTooShort(): boolean {
    return this.shown > 0;
  }

  /** True once for every time that the key was held long enough. */
  update(isDown: boolean, dt: number): boolean {
    const enough = Math.round(RESCUE_HOLD_SECONDS / dt);
    this.held = isDown ? this.held + 1 : 0;
    if (this.held >= enough) this.shown = 0;
    else if (isDown) this.shown = Math.round(SHOWN_SECONDS / dt);
    else if (this.shown > 0) this.shown -= 1;
    return this.held === enough;
  }
}
