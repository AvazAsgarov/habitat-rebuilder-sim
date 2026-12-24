/** Finds the trees, finished or not, in one container. */
import { TREES_PER_CONTAINER } from '../spec/rules';
import type { StateView } from './state-view';
import { isUpright, standsOn } from './support';

export interface Stack {
  readonly first: number;
  readonly second: number | null;
  readonly cone: number | null;
}

/** 1 for a block, 2 for two blocks, 3 for a finished tree. */
const levels = (stack: Stack): number =>
  1 + Number(stack.second !== null) + Number(stack.cone !== null);

/**
 * The stacks that earn points: at most two per container, the highest ones. What the own robot has
 * not let go of does not stand by itself yet. A robot that only touches a piece changes nothing.
 */
export function countedStacks(
  view: StateView,
  container: number,
  inside: readonly number[],
  grasped: ReadonlySet<number>,
): Stack[] {
  const used = new Set<number>();
  const released = (id: number): boolean => !grasped.has(id);

  /** The released, upright piece of this kind that stands on the given block. */
  const takeFrom = (lower: number, kind: 'block' | 'cone'): number | null => {
    for (const id of view.neighbours(lower)) {
      const piece = view.piece(id);
      if (piece.kind !== kind || used.has(id) || !released(id)) continue;
      if (!isUpright(piece) || !standsOn(piece, view.piece(lower))) continue;
      used.add(id);
      return id;
    }
    return null;
  };

  return inside
    .filter((id) => {
      const piece = view.piece(id);
      const onFloor = view.floorsUnder(id).includes(container);
      return piece.kind === 'block' && onFloor && released(id) && isUpright(piece);
    })
    .map((first) => {
      const second = takeFrom(first, 'block');
      const cone = second === null ? null : takeFrom(second, 'cone');
      return { first, second, cone };
    })
    .sort((a, b) => levels(b) - levels(a))
    .slice(0, TREES_PER_CONTAINER);
}
