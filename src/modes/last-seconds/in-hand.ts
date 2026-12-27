/** The pieces in the hand that would cost points if the match ended now. */
import { keptBy } from '../../rules/places';
import { StateView } from '../../rules/state-view';
import { robotOf } from '../../sim/robot-of';
import type { PieceState, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';

/** Seconds that a change has to last. The score waits as long before it shows points won. */
const LASTS = 0.25;

export class InHand {
  pieces: readonly PieceState[];
  /** When the hand last held what is shown. */
  private seenAt: number;

  constructor(
    private readonly team: Team,
    start: WorldState,
  ) {
    this.pieces = this.keptIn(start);
    this.seenAt = start.time;
  }

  /** Call it once for every step. */
  look(state: WorldState): void {
    const now = this.keptIn(state);
    const isSame =
      now.length === this.pieces.length && now.every(({ id }, i) => id === this.pieces[i]!.id);
    if (isSame || state.time - this.seenAt >= LASTS) {
      this.pieces = now;
      this.seenAt = state.time;
    }
  }

  private keptIn(state: WorldState): readonly PieceState[] {
    const robot = robotOf(state, this.team);
    if (!robot.gripClosed) return [];
    const kept = keptBy(new StateView(state), robot);
    return state.pieces.filter(({ id }) => kept.includes(id));
  }
}
