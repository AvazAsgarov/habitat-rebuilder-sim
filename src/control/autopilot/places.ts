/** Where the trees go. */
import { CONTAINER_SPOTS, type Team } from '../../spec/field';

export interface TreePlace {
  /** Position in CONTAINER_SPOTS. */
  readonly container: number;
  readonly x: number;
  readonly z: number;
}

/**
 * Two trees share the length of a container: this far from its middle both have about 3 cm of air
 * to the walls and to each other.
 */
const FROM_MIDDLE = 0.055;
/** The lane beside the nursery leads straight to these containers, counted from the outer wall. */
const ORDER = [1, 0, 2, 3];

/** Every place for a tree, the easiest to reach first. */
export const treePlaces = (team: Team): TreePlace[] => {
  const own = CONTAINER_SPOTS.map(({ team: owner, position }, container) => ({
    owner,
    container,
    x: position[0],
    z: position[2],
  }))
    .filter(({ owner }) => owner === team)
    .sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
  return ORDER.flatMap((index) => {
    const { container, x, z } = own[index]!;
    return [-1, 1].map((end) => ({ container, x: x + end * FROM_MIDDLE, z }));
  });
};
