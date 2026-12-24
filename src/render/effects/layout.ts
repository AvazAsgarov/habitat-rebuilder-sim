/**
 * Finds room for the signs: beside their place, whole inside the picture and never on top of each
 * other. In CSS pixels from the upper left corner.
 */
import { clamp } from '../../shared/math';

export interface Size {
  readonly halfWidth: number;
  readonly halfHeight: number;
}

export interface Box extends Size {
  readonly x: number;
  readonly y: number;
}

/** The part of the picture that signs may use. */
export interface Room {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** A sign stands left (-1) or right (1) of its place, and stays there for its whole life. */
export type Side = -1 | 1;

export interface Wish extends Size {
  /** Its place on the screen. */
  readonly x: number;
  readonly y: number;
  /** Free pixels between the place and the sign. */
  readonly gap: number;
}

/** Pixels between two signs. */
const APART = 3;

export const overlap = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
  Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight;

/** The same box, moved as little as possible so that all of it is in the picture. */
export const inside = (box: Box, { left, right, top, bottom }: Room): Box => ({
  ...box,
  // In a picture that is too small for it, the beginning of the text counts.
  x: Math.max(left + box.halfWidth, Math.min(right - box.halfWidth, box.x)),
  y: clamp(box.y, top + box.halfHeight, Math.max(top + box.halfHeight, bottom - box.halfHeight)),
});

/**
 * Where the sign stands now: as wished, or else as little above or below that as the others allow.
 * From one picture to the next that is a small step, so signs push each other but never jump.
 */
export function placeSign(wish: Wish, side: Side, others: readonly Box[], room: Room): Box {
  const { x, y, gap, halfWidth, halfHeight } = wish;
  const at = (height: number): Box =>
    inside({ x: x + side * (gap + halfWidth), y: height, halfWidth, halfHeight }, room);
  const wanted = at(y);
  const free = [
    wanted,
    ...others.flatMap((other) => {
      const step = other.halfHeight + halfHeight + APART;
      return [at(other.y - step), at(other.y + step)];
    }),
  ].filter((box) => !others.some((other) => overlap(box, other)));
  const way = (box: Box): number => Math.abs(box.y - wanted.y);
  return (
    free.reduce<Box | null>((best, box) => (best && way(best) <= way(box) ? best : box), null) ??
    wanted
  );
}

/** The preferred side, unless the other one brings the sign clearly closer to its place. */
export function chooseSide(wish: Wish, preferred: Side, others: readonly Box[], room: Room): Side {
  const cost = (side: Side): number => {
    const box = placeSign(wish, side, others, room);
    if (others.some((other) => overlap(box, other))) return Infinity;
    return Math.hypot(box.x - wish.x - side * (wish.gap + wish.halfWidth), box.y - wish.y);
  };
  const other: Side = preferred === 1 ? -1 : 1;
  return cost(other) + wish.halfHeight < cost(preferred) ? other : preferred;
}
