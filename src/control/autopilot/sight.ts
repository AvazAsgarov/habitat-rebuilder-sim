/** What a driver can see at a glance: which pieces can be taken, are in the way, or are in hand. */
import { isUpright } from '../../rules/support';
import type { PieceState, WorldState } from '../../sim/types';
import { containerAt, sideAt } from '../../rules/zones';
import { pieceHeight } from '../../spec/pieces';
import type { Player } from './player';

/** A piece whose base is lower than this lies on the mat, on a thin container floor or on tape. */
const ON_FLOOR = 0.008;
/** The hand holds what is this close to its middle, and above everything that lies around. */
const IN_HAND = 0.05;
const LIFTED = 0.08;

const baseOf = ({ kind, position }: PieceState): number => position[1] - pieceHeight(kind) / 2;

export const beside = (piece: PieceState, x: number, z: number): number =>
  Math.hypot(piece.position[0] - x, piece.position[2] - z);

/** Pieces that a robot could push around: everything low that is not in a container. */
export const lyingAround = ({ pieces }: WorldState): PieceState[] =>
  pieces.filter(
    (piece) => baseOf(piece) < LIFTED && containerAt(piece.position[0], piece.position[2]) < 0,
  );

/** It stands on the mat the right way up, so a hand can take it. */
export const canBeTaken = (piece: PieceState): boolean =>
  isUpright(piece) &&
  baseOf(piece) < ON_FLOOR &&
  containerAt(piece.position[0], piece.position[2]) < 0;

/** Pieces that would cost points if the match ended now, as far as a hand can still take them. */
export const looseOnOwnSide = ({ state, team }: Player): PieceState[] =>
  state.pieces.filter(
    (piece) => canBeTaken(piece) && sideAt(piece.position[0], piece.position[2]) === team,
  );

/** The pieces that hang in the raised hand. */
export function inHand({ state, own }: Player): Set<number> {
  const [x, , z] = own.toolPoint;
  return new Set(
    state.pieces
      .filter((piece) => beside(piece, x, z) < IN_HAND && baseOf(piece) > LIFTED)
      .map(({ id }) => id),
  );
}

/** What the hand lets go now falls into the nursery, where it costs nothing. */
export const isAboveNursery = ({ own: { toolPoint } }: Player): boolean =>
  sideAt(toolPoint[0], toolPoint[2]) === null;

/** These pieces stand on each other at a spot, whichever is the lowest. */
export function isStack(
  { pieces }: WorldState,
  ids: readonly number[],
  spot: { readonly x: number; readonly z: number },
  floor: number,
): boolean {
  let height = floor;
  return ids
    .map((id) => pieces[id]!)
    .sort((a, b) => a.position[1] - b.position[1])
    .every((piece) => {
      const fits = Math.abs(baseOf(piece) - height) < ON_FLOOR;
      height += pieceHeight(piece.kind);
      return fits && isUpright(piece) && beside(piece, spot.x, spot.z) < IN_HAND;
    });
}
