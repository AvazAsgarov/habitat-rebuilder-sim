/**
 * The pieces that cost the points of a loose one: those on the mat, what is in the hand, and what the
 * robot has brought to the side of the other team. During play the referee charges only the first of
 * them, and he waits until it lasts. A piece that falls out of the hand would be free until then.
 */
import { keptBy, looseOn } from '../../rules/places';
import { StateView } from '../../rules/state-view';
import { sideAt } from '../../rules/zones';
import type { PieceState, WorldState } from '../../sim/types';
import { otherTeam, type Team } from '../../spec/field';
import { GAIN_LASTS, LOSS_LASTS } from '../settled-score';

/** What has changed for good. */
interface Change {
  /** They do not cost anything any more. */
  readonly saved: readonly PieceState[];
  /** They cost points now, and not because the hand has taken them. */
  readonly lost: readonly PieceState[];
  /** Since when it is like this. */
  readonly since: number;
}

export class CostlyPieces {
  now: readonly PieceState[];
  /** Which of them the robot carries. */
  held: readonly number[];
  /** These lay on the other side from the beginning. */
  private readonly theirs: ReadonlySet<number>;
  /** When `now` was last true. */
  private seenAt: number;

  constructor(
    private readonly team: Team,
    start: WorldState,
  ) {
    const theirs = start.pieces.filter((piece) => this.isAcross(piece));
    this.theirs = new Set(theirs.map(({ id }) => id));
    const { costly, held } = this.lookAt(start);
    [this.now, this.held] = [costly, held];
    this.seenAt = start.time;
  }

  /** Call it once for every step. */
  look(state: WorldState): Change | null {
    const { costly, held } = this.lookAt(state);
    const known = state.pieces.filter(({ id }) => this.now.some((piece) => piece.id === id));
    const saved = without(known, costly);
    const taken = without(costly, known);
    const lost = taken.filter(({ id }) => !held.includes(id));
    this.held = held;
    const isSame = saved.length === 0 && taken.length === 0;
    const since = this.seenAt;
    const isEarly = state.time - since < (lost.length > 0 ? LOSS_LASTS : GAIN_LASTS);
    // The signs follow the pieces, also while a change has to last.
    this.now = !isSame && isEarly ? known : costly;
    if (!isSame && isEarly) return null;
    this.seenAt = state.time;
    return isSame ? null : { saved, lost, since };
  }

  /** On the floor of the other side or in a container there. */
  broughtOver(state: WorldState): readonly PieceState[] {
    return state.pieces.filter((piece) => this.isAcross(piece) && !this.theirs.has(piece.id));
  }

  private isAcross({ position: [x, , z] }: PieceState): boolean {
    return sideAt(x, z) === otherTeam(this.team);
  }

  private lookAt(state: WorldState) {
    const view = new StateView(state);
    const robot = state.robots.find(({ team }) => team === this.team)!;
    const held = robot.gripClosed ? keptBy(view, robot) : [];
    const loose = looseOn(view, this.team, []);
    const over = this.broughtOver(state);
    const costly = state.pieces.filter(
      (piece) => held.includes(piece.id) || loose.includes(piece.id) || over.includes(piece),
    );
    return { costly, held };
  }
}

const without = (some: readonly PieceState[], others: readonly PieceState[]): PieceState[] =>
  some.filter(({ id }) => !others.some((other) => other.id === id));
