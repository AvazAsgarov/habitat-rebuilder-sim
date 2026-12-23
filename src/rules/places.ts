/** Where the pieces are: in a container, loose on a side, or neither. */
import type { PieceState } from '../sim/types';
import { TEAMS, type Team } from '../spec/field';
import { grippedBy } from './hands';
import type { StateView } from './state-view';
import { containerAt, sideAt } from './zones';

/** The container a piece is in or above, as a position in CONTAINER_SPOTS, or -1. */
export const containerOf = (view: StateView, piece: PieceState): number =>
  view.onGround.has(piece.id) ? -1 : containerAt(piece.position[0], piece.position[2]);

/** Pieces in the claw of any robot. */
export const inAnyClaw = (view: StateView): ReadonlySet<number> =>
  new Set(TEAMS.flatMap((team) => [...grippedBy(view, team)]));

/** Pieces on a team's side, outside the containers and not in a claw. */
export function looseOn(view: StateView, team: Team): number[] {
  const gripped = inAnyClaw(view);
  const loose: number[] = [];
  for (const piece of view.state.pieces) {
    if (sideAt(piece.position[0], piece.position[2]) !== team) continue;
    if (containerOf(view, piece) >= 0 || gripped.has(piece.id)) continue;
    loose.push(piece.id);
  }
  return loose;
}
