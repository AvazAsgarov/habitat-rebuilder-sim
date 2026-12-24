/**
 * Finds places for the numbers that count pieces in a replay: over each piece, or beside all of them
 * when they lie so close together that the numbers would cover them or each other.
 */
import { inside, overlap, type Box, type Room, type Side } from './layout';
import type { Target } from './labels';

/** Half the side of the plate, in heights of its text. */
export const PLATE = 0.74;
/** Between two plates of a column, in the same way. */
const GAP = 0.18;
/** The lines from a column to its pieces are at least this long. */
const LINE = 0.9;

/** A piece on the screen: its middle, and how far it reaches from there. */
export interface Counted extends Target {
  readonly reach: number;
}

export interface CountPlate extends Target {
  /** The piece, when the number does not stand right over it. */
  readonly target?: Target;
}

export function placeCounts(
  pieces: readonly Counted[],
  tall: number,
  side: Side,
  room: Room,
): CountPlate[] {
  const half = PLATE * tall;
  const box = (x: number, y: number): Box => ({ x, y, halfWidth: half, halfHeight: half });
  const over = pieces.map(({ x, y, reach }) => box(x, y - reach - half));
  const isCrowded = (i: number, k: number): boolean =>
    overlap(over[i]!, over[k]!) || covers(over[i]!, pieces[k]!) || covers(over[k]!, pieces[i]!);

  const plates = over.map(({ x, y }): CountPlate => ({ x, y }));
  for (const group of groupsOf(pieces.length, isCrowded)) {
    if (group.length === 1) continue;
    const own = group.map((i) => pieces[i]!);
    const edge = Math.max(...own.map(({ x, reach }) => side * x + reach));
    const x = side * (edge + LINE * tall + half);
    const step = 2 * half + GAP * tall;
    const long = (group.length - 1) * step + 2 * half;
    const middle = own.reduce((sum, { y }) => sum + y, 0) / own.length;
    const column = inside({ x, y: middle, halfWidth: half, halfHeight: long / 2 }, room);
    // From top to bottom like the pieces, so that no line crosses another one.
    const order = [...group].sort((a, b) => pieces[a]!.y - pieces[b]!.y);
    order.forEach((i, place) => {
      const y = column.y - long / 2 + half + place * step;
      plates[i] = { x: column.x, y, target: pieces[i]! };
    });
  }
  return plates;
}

const covers = (plate: Box, { x, y, reach }: Counted): boolean =>
  overlap(plate, { x, y, halfWidth: reach / 2, halfHeight: reach / 2 });

/** Everything that hangs together, also through others. */
function groupsOf(count: number, isTogether: (a: number, b: number) => boolean): number[][] {
  let groups: number[][] = [];
  for (let i = 0; i < count; i++) {
    const near = groups.filter((group) => group.some((k) => isTogether(i, k)));
    groups = [...groups.filter((group) => !near.includes(group)), [...near.flat(), i]];
  }
  return groups;
}
