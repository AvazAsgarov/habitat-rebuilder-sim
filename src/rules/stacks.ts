/** Finds the trees, finished or not, in one container. */
import type { PieceKind } from '../spec/pieces';
import { TREES_PER_CONTAINER } from '../spec/rules';
import type { StateView } from './state-view';
import { isUpright, standsOn } from './support';

export interface Stack {
  readonly first: number;
  readonly second: number | null;
  readonly cone: number | null;
  /** These and everything else that rests on them, such as a third block. */
  readonly pieces: ReadonlySet<number>;
}

/** 1 for a block, 2 for two blocks, 3 for a finished tree. */
const levels = (stack: Stack): number =>
  1 + Number(stack.second !== null) + Number(stack.cone !== null);

/**
 * All stacks that stand on the container's floor, the highest first. What the own robot has not let
 * go of does not stand by itself yet. A robot that only touches a piece changes nothing.
 */
export function findStacks(
  view: StateView,
  container: number,
  inside: readonly number[],
  grasped: ReadonlySet<number>,
): Stack[] {
  const used = new Set<number>();
  const restOn = (lower: number): number[] =>
    view.neighbours(lower).filter((id) => standsOn(view.piece(id), view.piece(lower)));

  /** The released, upright piece of this kind that stands on the given block. */
  const takeFrom = (lower: number, kind: PieceKind): number | null => {
    for (const id of restOn(lower)) {
      const piece = view.piece(id);
      if (piece.kind !== kind || used.has(id) || grasped.has(id) || !isUpright(piece)) continue;
      used.add(id);
      return id;
    }
    return null;
  };

  return inside
    .filter((id) => {
      const piece = view.piece(id);
      const onFloor = view.floorsUnder(id).includes(container);
      return piece.kind === 'block' && onFloor && !grasped.has(id) && isUpright(piece);
    })
    .map((first) => {
      const second = takeFrom(first, 'block');
      const cone = second === null ? null : takeFrom(second, 'cone');
      const pieces = new Set([first]);
      // A Set also visits what is added during the loop, so this climbs the whole stack.
      for (const lower of pieces) for (const id of restOn(lower)) pieces.add(id);
      return { first, second, cone, pieces };
    })
    .sort((a, b) => levels(b) - levels(a));
}

/** The stacks that earn points. */
export const countedStacks = (stacks: readonly Stack[]): readonly Stack[] =>
  stacks.slice(0, TREES_PER_CONTAINER);

/**
 * Two touching pieces: does one of them belong to a tree that the other one does not come from? A
 * piece that lies against the only stack in its container, and that this stack still lacks, may
 * have fallen from it. There is no other tree then, so it gets the benefit of the doubt.
 */
export function touchTrees(
  view: StateView,
  stacks: readonly Stack[],
  a: number,
  b: number,
): boolean {
  const lacks = (stack: Stack, id: number): boolean =>
    stack[view.piece(id).kind === 'block' ? 'second' : 'cone'] === null;
  const isTouchedFromOutside = (stack: Stack, own: number, other: number): boolean =>
    stack.pieces.has(own) &&
    !stack.pieces.has(other) &&
    !(stacks.length === 1 && lacks(stack, other));
  return countedStacks(stacks).some(
    (stack) => isTouchedFromOutside(stack, a, b) || isTouchedFromOutside(stack, b, a),
  );
}
