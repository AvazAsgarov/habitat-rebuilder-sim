/** Where the pieces are: in a container, loose on a side, or neither. */
import type { PieceState, RobotState } from '../sim/types';
import { NURSERY, TEAMS, type Team } from '../spec/field';
import { heldBy } from './hands';
import type { StateView } from './state-view';
import { isAbove } from './support';
import { containerAt, holds, sideAt } from './zones';

/** The container a piece is in or above, as a position in CONTAINER_SPOTS, or -1. */
export const containerOf = (view: StateView, piece: PieceState): number =>
  view.onGround.has(piece.id) ? -1 : containerAt(piece.position[0], piece.position[2]);

/** Pieces that any robot holds. */
export const heldByAny = (view: StateView): ReadonlySet<number> =>
  new Set(TEAMS.flatMap((team) => [...heldBy(view, team)]));

/**
 * Pieces on a team's side, outside the containers and not held. Those that others brought while its
 * robot stood still are `given`, and do not count.
 */
export function looseOn(view: StateView, team: Team, given: readonly number[]): number[] {
  const held = heldByAny(view);
  const loose: number[] = [];
  for (const piece of view.state.pieces) {
    if (sideAt(piece.position[0], piece.position[2]) !== team) continue;
    if (containerOf(view, piece) >= 0 || held.has(piece.id) || given.includes(piece.id)) continue;
    loose.push(piece.id);
  }
  return loose;
}

/** What is left in the nursery costs nothing, and that includes a robot which is completely inside. */
export const isKeepingFree = ({ footprint }: RobotState): boolean => holds(NURSERY, footprint);

/**
 * Pieces that a robot has kept when the match ends, and that count as left on the field. One that
 * stands on a stack in a container is put down, also when the hand is still closed round it.
 */
export function keptBy(view: StateView, robot: RobotState): number[] {
  if (isKeepingFree(robot)) return [];
  const held = heldBy(view, robot.team);
  const standsOnStack = (id: number): boolean =>
    view
      .neighbours(id)
      .filter((lower) => isAbove(view.piece(id), view.piece(lower)))
      .some((lower) => !held.has(lower) || standsOnStack(lower));
  return [...held].filter((id) => containerOf(view, view.piece(id)) < 0 || !standsOnStack(id));
}
