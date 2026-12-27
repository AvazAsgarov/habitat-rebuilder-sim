/** What one team has of a set: the two blocks and the cone of one tree. */
import { TREE } from '../../control/bot/stacks';
import type { StateView } from '../../rules/state-view';
import { isUpright } from '../../rules/support';
import { robotOf } from '../../sim/robot-of';
import type { PieceState } from '../../sim/types';
import { insideRect, PLAN, rectToWorld, type FloorRect, type Team } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import { Hand } from '../hand';
import { RestingPieces } from '../resting-pieces';

/** One step for every piece, and one when all of them are at home. */
export const STEPS = TREE.length + 1;

/** Seen from above, a piece this close to the hand is in it or right under it. In metres. */
const AT_HAND = 0.05;

const kindsOf = (pieces: readonly PieceState[]): PieceKind[] => pieces.map(({ kind }) => kind);

/** The pieces of a set that are not among these, in the order of `set`. */
export function missingFrom(set: readonly PieceKind[], has: readonly PieceKind[]): PieceKind[] {
  const left = [...has];
  return set.filter((kind) => {
    const at = left.indexOf(kind);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

export class Gathering {
  /** Beyond the bumper: the planting area of the team. */
  readonly home: FloorRect;
  /** The kinds in the hand, and those in the hand or at home. */
  inHand: readonly PieceKind[] = [];
  has: readonly PieceKind[] = [];
  /** The robot is on the other side of the bumper. */
  isAcross = false;
  /** Match time when each step was done. A piece that gets lost takes its step back. */
  readonly steps: number[] = [];
  private readonly hand: Hand;
  private readonly resting = new RestingPieces();
  /**
   * What the hand has taken. For the next piece it opens and sets the first ones on top of that: they
   * are not lost as long as it stays above them.
   */
  private taken: ReadonlySet<number> = new Set();
  private atHome: ReadonlySet<number> = new Set();

  constructor(private readonly team: Team) {
    this.home = rectToWorld(team === 'blue' ? PLAN.bluePlanting : PLAN.redPlanting);
    this.hand = new Hand(team);
  }

  /** Call it once for every step. */
  update(view: StateView): void {
    const { time, pieces } = view.state;
    const robot = robotOf(view.state, this.team);
    const held = this.hand.look(view);
    const heldIds = new Set(held.map(({ id }) => id));
    this.resting.update(view.state, (id) => (heldIds.has(id) ? 'held' : 'free'));
    this.isAcross = robot.position[2] < this.home.maxZ;
    const isAtHome = (piece: PieceState): boolean => {
      const [x, , z] = piece.position;
      if (!insideRect(this.home, x, z)) return false;
      if (heldIds.has(piece.id)) return this.isAcross;
      // A piece that the hand has just let go of here still sways.
      return isUpright(piece) && (this.atHome.has(piece.id) || this.resting.has(piece.id));
    };
    const isTaken = ({ id, position: [x, , z] }: PieceState): boolean => {
      const [handX, , handZ] = robot.toolPoint;
      return heldIds.has(id) || (this.taken.has(id) && Math.hypot(x - handX, z - handZ) < AT_HAND);
    };
    const home = pieces.filter(isAtHome);
    const taken = pieces.filter(isTaken);
    this.atHome = new Set(home.map(({ id }) => id));
    this.taken = new Set(taken.map(({ id }) => id));
    this.inHand = kindsOf(taken.filter(({ id }) => heldIds.has(id) || !this.atHome.has(id)));
    this.has = kindsOf(pieces.filter(({ id }) => this.taken.has(id) || this.atHome.has(id)));

    const isComplete = missingFrom(TREE, kindsOf(home)).length === 0;
    const done = isComplete ? STEPS : TREE.length - missingFrom(TREE, this.has).length;
    this.steps.length = Math.min(this.steps.length, done);
    while (this.steps.length < done) this.steps.push(time);
  }

  get isComplete(): boolean {
    return this.steps.length === STEPS;
  }

  /** Without the pieces in the hand, more of the set would be missing. */
  get carriesUseful(): boolean {
    const atHome = missingFrom(this.has, this.inHand);
    return missingFrom(TREE, atHome).length > missingFrom(TREE, this.has).length;
  }
}
