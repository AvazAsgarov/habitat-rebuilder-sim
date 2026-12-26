/** Divides the thinking into small portions, so that no physics step takes long. */
import type { Keys, Player } from '../autopilot/player';

/** So much work fits into one step. To look at one leg closely counts as one. */
const MOST = 40;

export class Portions {
  private done = 0;

  constructor(private readonly player: Player) {}

  /** Notes some work. When it was enough for one step, the rest has to wait for the next. */
  *add(work: number): Keys {
    this.done += work;
    if (this.done < MOST) return;
    this.done = 0;
    yield* this.player.hold();
  }
}
