/**
 * Finds places for the numbers that count pieces in a replay. A number stands right over its piece.
 * Where pieces lie so close together that it would hide one of them, their numbers stand in a column
 * beside them, each with a line to its piece.
 */
import { inside, overlap, type Box, type Room, type Side } from './layout';
import type { Target } from './labels';

/** Half the side of the plate, in heights of its text. The other lengths are in the same unit. */
export const PLATE = 0.74;
/** Between a plate and the piece under it, and between two plates of a column. */
const GAP = 0.18;
/** The lines from a column to its pieces are at least this long. */
const LINE = 0.9;
/** A place on the wrong side is as bad as one that is this much farther away. */
const WRONG_SIDE = 2;
/** So is a line that crosses another line, or a piece that is not its own. */
const CROSSING = 4;
/** Something that has to be read or seen is hidden. Worse than any way across the picture. */
const HIDDEN = 1e5;

export interface CountPlate extends Target {
  /** The middle of its piece, when the number does not stand right over it. */
  readonly target?: Target;
}

interface Line {
  readonly from: Target;
  readonly to: Target;
}

/** `pieces` are their outlines on the screen, `covered` is what the numbers must not go under. */
export function placeCounts(
  pieces: readonly Box[],
  tall: number,
  side: Side,
  room: Room,
  covered: readonly Box[] = [],
): CountPlate[] {
  const half = PLATE * tall;
  const step = 2 * half + GAP * tall;
  const plateAt = (x: number, y: number): Box => ({ x, y, halfWidth: half, halfHeight: half });
  const over = pieces.map(({ x, y, halfHeight }) => plateAt(x, y - halfHeight - GAP * tall - half));
  const isCrowded = (i: number, k: number): boolean =>
    overlap(over[i]!, over[k]!) || overlap(over[i]!, pieces[k]!) || overlap(over[k]!, pieces[i]!);
  const isOpen = (box: Box): boolean =>
    isInside(box, room) && !covered.some((other) => overlap(box, other));

  const plates: CountPlate[] = [];
  const taken: Box[] = [];
  const lines: Line[] = [];
  const rest: number[][] = [];
  for (const group of groupsOf(pieces.length, isCrowded)) {
    const [i] = group as [number];
    if (group.length > 1 || !isOpen(over[i]!)) {
      rest.push(group);
      continue;
    }
    plates[i] = { x: over[i]!.x, y: over[i]!.y };
    taken.push(over[i]!);
  }

  /** From top to bottom like the pieces, so that no line crosses another one of the column. */
  const columnAt = (group: readonly number[], { x, y }: Target): Box[] =>
    group.map((_, place) => plateAt(x, y + (place - (group.length - 1) / 2) * step));

  const costOf = (group: readonly number[], column: readonly Box[]): number => {
    const own = column.map((from, k): Line => ({ from, to: pieces[group[k]!]! }));
    const others = pieces.filter((_, i) => !group.includes(i));
    const hidden =
      count(column, [...pieces, ...taken, ...covered], overlap) +
      count(own, taken, passes) +
      count(lines, column, passes) +
      own.reduce(
        (sum, line, k) => sum + column.filter((box, i) => i !== k && passes(line, box)).length,
        0,
      );
    const crossings = count(own, others, passes) + count(own, lines, crosses);
    return hidden * HIDDEN + crossings * CROSSING * tall;
  };

  const place = (group: readonly number[]): void => {
    const own = group.map((i) => pieces[i]!);
    const middle = own.reduce((sum, { y }) => sum + y, 0) / own.length;
    const halfHeight = ((group.length - 1) * step) / 2 + half;
    const wish = (to: Side): Target => {
      const edge = Math.max(...own.map(({ x, halfWidth }) => to * x + halfWidth));
      return { x: to * (edge + LINE * tall + half), y: middle };
    };
    const wishes = ([side, -side] as Side[]).map((to) => ({
      ...wish(to),
      price: to === side ? 0 : WRONG_SIDE * tall,
    }));
    const farthest = Math.max(room.right - room.left, room.bottom - room.top);
    let best: Box[] = [];
    let least = Infinity;
    // Outwards from the best place, until nothing better can come.
    for (let ring = 0; ring * half < Math.min(least, farthest); ring++) {
      for (const [right, down] of ringOf(ring)) {
        for (const { x, y, price } of wishes) {
          const way = price + Math.hypot(right, down) * half;
          if (way >= least) continue;
          const wanted = { x: x + right * half, y: y + down * half, halfWidth: half, halfHeight };
          const column = columnAt(group, inside(wanted, room));
          const cost = way + costOf(group, column);
          if (cost < least) [best, least] = [column, cost];
        }
      }
    }
    if (least >= HIDDEN && group.length > 1) return group.forEach((i) => place([i]));
    best.forEach((box, k) => {
      const target = pieces[group[k]!]!;
      plates[group[k]!] = { x: box.x, y: box.y, target };
      lines.push({ from: box, to: target });
    });
    taken.push(...best);
  };

  // The longest column needs the most room.
  for (const group of rest.sort((a, b) => b.length - a.length)) {
    place(group.sort((a, b) => pieces[a]!.y - pieces[b]!.y));
  }
  return plates;
}

const count = <A, B>(
  some: readonly A[],
  others: readonly B[],
  isBad: (one: A, other: B) => boolean,
): number => some.reduce((sum, one) => sum + others.filter((other) => isBad(one, other)).length, 0);

const isInside = ({ x, y, halfWidth, halfHeight }: Box, room: Room): boolean =>
  x - halfWidth >= room.left &&
  x + halfWidth <= room.right &&
  y - halfHeight >= room.top &&
  y + halfHeight <= room.bottom;

/** The steps to all places of a square round the middle, this many steps from it. */
function ringOf(far: number): [number, number][] {
  if (far === 0) return [[0, 0]];
  return Array.from({ length: 2 * far }, (_, i) => i - far).flatMap((k): [number, number][] => [
    [k, -far],
    [far, k],
    [-k, far],
    [-far, -k],
  ]);
}

/** Does the line go through the box? */
export function passes({ from, to }: Line, box: Box): boolean {
  let [start, end] = [0, 1];
  for (const [at, way, middle, half] of [
    [from.x, to.x - from.x, box.x, box.halfWidth],
    [from.y, to.y - from.y, box.y, box.halfHeight],
  ] as const) {
    if (way === 0) {
      if (Math.abs(at - middle) >= half) return false;
      continue;
    }
    const [a, b] = [(middle - half - at) / way, (middle + half - at) / way];
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
  }
  return start < end;
}

function crosses(one: Line, other: Line): boolean {
  const isLeft = ({ from, to }: Line, { x, y }: Target): boolean =>
    (to.x - from.x) * (y - from.y) > (to.y - from.y) * (x - from.x);
  return (
    isLeft(one, other.from) !== isLeft(one, other.to) &&
    isLeft(other, one.from) !== isLeft(other, one.to)
  );
}

/** Everything that hangs together, also through others. */
function groupsOf(count: number, isTogether: (a: number, b: number) => boolean): number[][] {
  let groups: number[][] = [];
  for (let i = 0; i < count; i++) {
    const near = groups.filter((group) => group.some((k) => isTogether(i, k)));
    groups = [...groups.filter((group) => !near.includes(group)), [...near.flat(), i]];
  }
  return groups;
}
