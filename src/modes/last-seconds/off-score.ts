/**
 * The pieces that cost points although the score says nothing about them: what is in the hand, and
 * what the robot has brought to the side of the other team.
 */
import { keptBy } from '../../rules/places';
import { StateView } from '../../rules/state-view';
import { sideAt } from '../../rules/zones';
import type { PieceState, WorldState } from '../../sim/types';
import { otherTeam, type Team } from '../../spec/field';

/** Seconds that a change has to last. The score waits as long before it shows points won. */
const LASTS = 0.25;

export class OffScore {
  pieces: readonly PieceState[];
  /** These lay on the other side from the beginning. */
  private readonly theirs: ReadonlySet<number>;
  /** When `pieces` was last true. */
  private seenAt: number;

  constructor(
    private readonly team: Team,
    start: WorldState,
  ) {
    const theirs = start.pieces.filter((piece) => this.isAcross(piece));
    this.theirs = new Set(theirs.map(({ id }) => id));
    this.pieces = this.piecesIn(start);
    this.seenAt = start.time;
  }

  /** Call it once for every step. */
  look(state: WorldState): void {
    const now = this.piecesIn(state);
    const isSame =
      now.length === this.pieces.length && now.every(({ id }, i) => id === this.pieces[i]!.id);
    if (isSame || state.time - this.seenAt >= LASTS) {
      this.pieces = now;
      this.seenAt = state.time;
    }
  }

  /** On the floor of the other side or in a container there. */
  broughtOver(state: WorldState): readonly PieceState[] {
    return state.pieces.filter((piece) => this.isAcross(piece) && !this.theirs.has(piece.id));
  }

  private isAcross({ position: [x, , z] }: PieceState): boolean {
    return sideAt(x, z) === otherTeam(this.team);
  }

  private piecesIn(state: WorldState): readonly PieceState[] {
    const kept = this.keptIn(state);
    const over = this.broughtOver(state);
    return state.pieces.filter((piece) => kept.includes(piece.id) || over.includes(piece));
  }

  private keptIn(state: WorldState): readonly number[] {
    const robot = state.robots.find(({ team }) => team === this.team)!;
    return robot.gripClosed ? keptBy(new StateView(state), robot) : [];
  }
}
