/**
 * Finds a place for the number of each rule: behind the wall that it measures to, and never on top
 * of a piece, the hand or another sign.
 */
import type { Vec3 } from '../../shared/math';
import { CONTAINER } from '../../spec/field';
import { inside, overlap, type Box, type Size } from '../effects/layout';
import type { Place, Screen } from '../effects/screen';
import type { RoomMark } from './rulers';

export interface NumberPlate extends Box {
  readonly room: RoomMark;
  /** Which of the ways from the rule it went. */
  readonly way: number;
  /** The place on the screen that it speaks of, when it does not stand right beside it. */
  readonly target?: Place;
}

/** Distances between a rule and its number, in half heights of the plate. */
const NEXT_TO = 0.6;
const FARTHER = [2, 4, 7, 10, 14, 19, 25] as const;
const degrees = (angle: number): number => (angle * Math.PI) / 180;

interface Way {
  readonly gap: number;
  /** Clockwise, from straight on along the rule or from the right edge of the screen. */
  readonly turn: number;
  readonly isBeside: boolean;
}

/**
 * Best right behind the end of the rule. With no free place there, the number goes farther away and
 * a thin line leads to its rule: first downwards, because everything on the field stands upwards.
 */
const WAYS: readonly Way[] = [
  ...[0, 45, -45, 90, -90].map((turn) => ({ gap: NEXT_TO, turn: degrees(turn), isBeside: true })),
  ...FARTHER.flatMap((gap) =>
    [90, 45, 135, 0, 180, -45, -135].map((turn) => ({
      gap,
      turn: degrees(turn),
      isBeside: false,
    })),
  ),
];

/** The part of the screen that a thing with these corners takes. */
export function boxAround(corners: readonly Vec3[], screen: Screen): Box {
  const places = corners.map((corner) => screen.find(corner));
  const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)];
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    halfWidth: (right - left) / 2,
    halfHeight: (bottom - top) / 2,
  };
}

/** A container that is not this many numbers wide on the screen has room for the smallest one only. */
const WIDE_ENOUGH = 4;
/** A number that stands far off comes back when there is so much air around the better place, too. */
const AIR = 6;

/**
 * The numbers from the smallest room to the largest one: it is the smallest that counts. It always
 * finds a place, and without it there is none, or all would seem to be well. The others are only
 * shown right beside their rules. `last` are the numbers of the picture before: none of them jumps
 * without need.
 */
export function placeNumbers(
  rooms: readonly RoomMark[],
  screen: Screen,
  sizeOf: (room: RoomMark) => Size,
  taken: readonly Box[],
  last: readonly NumberPlate[],
): NumberPlate[] {
  const [smallest, ...others] = [...rooms].sort((a, b) => a.mm - b.mm);
  if (!smallest) return [];
  const before = (room: RoomMark): number | undefined =>
    last.find((plate) => isSameRule(plate.room, room))?.way;
  const first = placeNumber(smallest, screen, sizeOf(smallest), taken, before(smallest));
  if (!first) return [];
  const placed = [first];
  const wide = screen.pixels(CONTAINER.topLength, smallest.to);
  if (wide < WIDE_ENOUGH * 2 * first.halfWidth) return placed;
  for (const room of others) {
    const plate = placeNumber(room, screen, sizeOf(room), [...taken, ...placed], before(room));
    if (plate && !plate.target) placed.push(plate);
  }
  return placed;
}

function placeNumber(
  room: RoomMark,
  screen: Screen,
  size: Size,
  taken: readonly Box[],
  before: number | undefined,
): NumberPlate | null {
  const [start, end] = [screen.find(room.from), screen.find(room.to)];
  if (!end.isSeen) return null;
  // A rule without any length points up.
  const isLong = Math.hypot(end.x - start.x, end.y - start.y) > 0.5;
  const onward = isLong ? Math.atan2(end.y - start.y, end.x - start.x) : -Math.PI / 2;
  const middle = middleOf(start, end);
  const at = ({ gap, turn, isBeside }: Way): Box => {
    const angle = isBeside ? onward + turn : turn;
    const from = isBeside ? end : middle;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    // From the middle of a box to its edge in this direction.
    const edge = Math.min(size.halfWidth / Math.abs(x), size.halfHeight / Math.abs(y));
    const far = gap * size.halfHeight + edge;
    return inside({ x: from.x + far * x, y: from.y + far * y, ...size }, screen.room);
  };
  const isFree = (box: Box, air = 0): boolean => {
    const wider = { halfWidth: box.halfWidth + air, halfHeight: box.halfHeight + air };
    return !taken.some((other) => overlap({ ...box, ...wider }, other));
  };
  const old = before === undefined ? null : WAYS[before]!;
  const stays = old !== null && isFree(at(old));
  const free = WAYS.findIndex((way) => isFree(at(way), stays ? AIR : 0));
  const isBetter = free >= 0 && WAYS[free]!.isBeside && !old?.isBeside;
  const way = stays && !isBetter ? before! : free;
  if (way < 0) return null;
  const { isBeside } = WAYS[way]!;
  return { ...at(WAYS[way]!), room, way, ...(!isBeside && { target: middle }) };
}

const middleOf = (a: Place, b: Place): Place => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  isSeen: a.isSeen && b.isSeen,
});

/** Two walls of one container are farther apart than this, and a piece never moves so far at once. */
const SAME_WALL = 0.03;

const isSameRule = ({ to: a }: RoomMark, { to: b }: RoomMark): boolean =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < SAME_WALL;
