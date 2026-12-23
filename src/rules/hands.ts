/** Which pieces a robot has in its hands. */
import type { Team } from '../spec/field';
import type { StateView } from './state-view';
import { isAbove } from './support';

/** The pieces that touch the mechanism, and everything that rests on them. */
function reachOf(view: StateView, team: Team): Set<number> {
  const reach = new Set(view.inMechanism[team]);
  // A Set also visits what is added during the loop, so this follows whole stacks.
  for (const lower of reach) {
    for (const upper of view.neighbours(lower)) {
      if (isAbove(view.piece(upper), view.piece(lower))) reach.add(upper);
    }
  }
  return reach;
}

/** Takes out pieces that something else carries, until nothing changes any more. */
function keepWhile(
  pieces: Set<number>,
  carried: (id: number, pieces: ReadonlySet<number>) => boolean,
): Set<number> {
  for (let before = -1; before !== pieces.size;) {
    before = pieces.size;
    for (const id of pieces) if (!carried(id, pieces)) pieces.delete(id);
  }
  return pieces;
}

/**
 * Held, as rule P-CARRY needs it: a piece in reach that touches neither floor, bumper, container
 * nor a piece that is not held.
 */
export const heldBy = (view: StateView, team: Team): Set<number> =>
  keepWhile(
    reachOf(view, team),
    (id, held) =>
      !view.onGround.has(id) &&
      view.floorsUnder(id).length === 0 &&
      view.wallsAt(id).length === 0 &&
      view.neighbours(id).every((other) => held.has(other)),
  );

/**
 * In the claw, as the end of the match needs it: like held, but brushing a wall or another piece
 * sideways does not matter. Otherwise a piece in the closed claw could count as loose, or cost
 * points at a wall it does not stand at.
 */
export const grippedBy = (view: StateView, team: Team): Set<number> =>
  keepWhile(
    reachOf(view, team),
    (id, gripped) =>
      !view.onGround.has(id) &&
      view.floorsUnder(id).length === 0 &&
      view
        .neighbours(id)
        .every((other) => gripped.has(other) || !isAbove(view.piece(id), view.piece(other))),
  );
