/** Which pieces go along when a robot is picked up: the ones it grips, and those on top of them. */
import { LAYER } from './jolt/engine';
import type { SimBody } from './jolt/body';

/**
 * `pairs` are the touching bodies, `robot` all bodies of one robot, `fingers` those of its claw with
 * the side they close from. A side may have more than one finger.
 */
export function heldPieces(
  pairs: readonly (readonly [SimBody, SimBody])[],
  robot: ReadonlySet<SimBody>,
  fingers: ReadonlyMap<SimBody, string>,
): Set<SimBody> {
  const neighbours = new Map<SimBody, SimBody[]>();
  for (const [a, b] of pairs) {
    neighbours.set(a, [...(neighbours.get(a) ?? []), b]);
    neighbours.set(b, [...(neighbours.get(b) ?? []), a]);
  }
  const isPiece = (body: SimBody): boolean => body.layer === LAYER.piece;
  const touching = (piece: SimBody): SimBody[] => neighbours.get(piece) ?? [];
  const isLyingSomewhere = (piece: SimBody): boolean =>
    touching(piece).some((body) => body.layer <= LAYER.fixed);
  const isGripped = (piece: SimBody): boolean =>
    new Set(touching(piece).flatMap((body) => fingers.get(body) ?? [])).size > 1;
  const isCarried = (piece: SimBody): boolean =>
    touching(piece).some((body) => robot.has(body) && body.ref.endsWith('mechanism')) &&
    !isLyingSomewhere(piece);

  const pieces = [...neighbours.keys()].filter(isPiece);
  const held = new Set(pieces.filter((piece) => isGripped(piece) || isCarried(piece)));
  // A set also visits what is added on the way, so this climbs a whole stack.
  for (const piece of held) {
    for (const other of touching(piece)) {
      if (isPiece(other) && !isLyingSomewhere(other)) held.add(other);
    }
  }
  return held;
}
