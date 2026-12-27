/** The pieces that a robot has in its hand. A contact that is missing for a moment drops nothing. */
import { heldBy } from '../rules/hands';
import { RATTLE_SECONDS } from '../rules/limits';
import type { StateView } from '../rules/state-view';
import type { PieceState } from '../sim/types';
import type { Team } from '../spec/field';

export class Hand {
  /** When each piece was last in the hand. */
  private readonly heldAt = new Map<number, number>();

  constructor(private readonly team: Team) {}

  /** Call it once for every step. */
  look(view: StateView): PieceState[] {
    const { time, pieces } = view.state;
    for (const id of heldBy(view, this.team)) this.heldAt.set(id, time);
    return pieces.filter(({ id }) => time - (this.heldAt.get(id) ?? -Infinity) < RATTLE_SECONDS);
  }
}
