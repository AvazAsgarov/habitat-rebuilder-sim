/**
 * What there is to build with: the stack that waits for its next piece, and pieces that lie in the
 * wrong place. The referee sees them anyway, and the display leads a new player by them.
 */
import { BUMPER, CONTAINER_SPOTS, type Team } from '../spec/field';
import type { PieceKind } from '../spec/pieces';
import { graspedBy } from './hands';
import { containerOf } from './places';
import { findStacks } from './stacks';
import type { StateView } from './state-view';
import { isUpright, standsOn } from './support';

export interface Building {
  /** Blocks in the highest stack in an own container on which the next piece can still stand. */
  readonly blocks: 0 | 1 | 2;
  /**
   * In the nursery a cone stands on this many blocks, so that a hand can take all of them together.
   * 0 as long as the hand holds something else.
   */
  readonly ready: 0 | 1 | 2;
  /** Loose pieces between the bumper and the own containers. */
  readonly strays: readonly Stray[];
}

export interface Stray {
  readonly kind: PieceKind;
  /** It stands as a piece has to stand in a tree. Otherwise it has fallen over. */
  readonly isUpright: boolean;
}

/** `loose`: what the referee counts as loose for this team. */
export function buildingOf(view: StateView, team: Team, loose: readonly number[]): Building {
  const grasped = graspedBy(view, team);
  return {
    blocks: blocksWaiting(view, team, grasped),
    ready: readyStack(view, grasped),
    strays: loose
      .map((id) => view.piece(id))
      .filter(({ position }) => position[2] < BUMPER.centerZ)
      .map((piece) => ({ kind: piece.kind, isUpright: isUpright(piece) })),
  };
}

/** Whatever else lies on a stack is in the way of the next piece. */
function blocksWaiting(view: StateView, team: Team, grasped: ReadonlySet<number>): 0 | 1 | 2 {
  let most: 0 | 1 | 2 = 0;
  CONTAINER_SPOTS.forEach((spot, container) => {
    if (spot.team !== team) return;
    const inside = view.state.pieces.filter((piece) => containerOf(view, piece) === container);
    const ids = inside.map(({ id }) => id);
    for (const { second, cone, pieces } of findStacks(view, container, ids, grasped)) {
      const blocks = second === null ? 1 : 2;
      if (cone === null && pieces.size === blocks && blocks > most) most = blocks;
    }
  });
  return most;
}

function readyStack(view: StateView, grasped: ReadonlySet<number>): 0 | 1 | 2 {
  const blockUnder = (id: number): number | undefined =>
    view
      .neighbours(id)
      .find(
        (lower) =>
          view.piece(lower).kind === 'block' && standsOn(view.piece(id), view.piece(lower)),
      );
  let most: 0 | 1 | 2 = 0;
  for (const cone of view.state.pieces) {
    if (cone.kind !== 'cone' || cone.position[2] < BUMPER.centerZ || !isUpright(cone)) continue;
    const upper = blockUnder(cone.id);
    if (upper === undefined) continue;
    const lower = blockUnder(upper);
    const bottom = lower ?? upper;
    const isFree = grasped.size === 0 || grasped.has(bottom);
    if (!view.onGround.has(bottom) || !isFree) continue;
    const blocks = lower === undefined ? 1 : 2;
    if (blocks > most) most = blocks;
  }
  return most;
}
