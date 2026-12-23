/** Which piece stands on which. */
import { add, dot, rotate, scale, sub, type Vec3 } from '../shared/math';
import type { PieceState } from '../sim/types';
import { pieceHeight, pieceRadius } from '../spec/pieces';
import { STACK_GAP, UPRIGHT_WITHIN } from './limits';

const LEAST_UPRIGHT = Math.cos(UPRIGHT_WITHIN);

/** The piece's own axis, pointing up. A block looks the same upside down, a cone does not. */
function axisOf(piece: PieceState): Vec3 {
  const axis = rotate(piece.rotation, [0, 1, 0]);
  return piece.kind === 'block' && axis[1] < 0 ? scale(axis, -1) : axis;
}

export const isUpright = (piece: PieceState): boolean => axisOf(piece)[1] >= LEAST_UPRIGHT;

/** The middle of the upper piece is above the lower piece. */
export function isAbove(upper: PieceState, lower: PieceState): boolean {
  const [x, y, z] = sub(upper.position, lower.position);
  return y > 0 && Math.hypot(x, z) <= pieceRadius(lower.kind);
}

/**
 * For two pieces that touch: the upper one sits flat on the lower one, as in a tree. Whether the
 * stack is upright is another question: one that leans is still one stack.
 */
export function standsOn(upper: PieceState, lower: PieceState): boolean {
  if (!isAbove(upper, lower)) return false;
  const lowerAxis = axisOf(lower);
  const top = add(lower.position, scale(lowerAxis, pieceHeight(lower.kind) / 2));
  const base = sub(upper.position, scale(axisOf(upper), pieceHeight(upper.kind) / 2));
  // Measured along the lower piece's axis, so that a stack may lean as a whole.
  return Math.abs(dot(sub(base, top), lowerAxis)) <= STACK_GAP;
}
