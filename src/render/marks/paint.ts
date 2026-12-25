/**
 * What a coach would lay on the mat for a drill, as flat pieces of tape: a line to cross with its
 * word beside it, and the corners around a goal. Pure numbers, so that the places can be tested.
 */
import type { Mark } from '../../modes/drill';
import { clamp, type Vec2 } from '../../shared/math';
import { CONTAINER, type FloorRect } from '../../spec/field';

export type LineMark = Extract<Mark, { kind: 'line' }>;
export type Word = LineMark['label'];

/** One flat rectangle on the ground. */
export interface Patch {
  readonly middle: Vec2;
  /** From the middle to its right and to its upper edge. */
  readonly right: Vec2;
  readonly up: Vec2;
  readonly look: 'white' | 'black' | Word;
}

/** Half the width of the tape. The robot has to get across the middle of it. */
const TAPE = 0.024;
/** The thin black line that is printed exactly there. */
const MIDDLE = 0.0016;
/** Edge of the squares on the finish line. The two rows meet in the middle. */
const SQUARE = 0.04;
/** Height of the capital letters, and the gap between them and the line. */
const CAPITALS = 0.2;
const GAP = 0.045;
/** A word that is read across its line has only this room before the bumper begins. */
const LONGEST: Readonly<Record<Word, number>> = { start: 0.34, turn: 0.24, finish: 0.34 };

const plus = ([a, b]: Vec2, [c, d]: Vec2, share = 1): Vec2 => [a + share * c, b + share * d];
const times = ([a, b]: Vec2, k: number): Vec2 => [a * k, b * k];
const dot = ([a, b]: Vec2, [c, d]: Vec2): number => a * c + b * d;

/** A quarter turn, seen from above. */
const toTheRight = ([x, z]: Vec2): Vec2 => [-z, x];

interface Course {
  readonly middle: Vec2;
  readonly length: number;
  /**
   * One metre across the line towards the middle of the field, and one metre along it to the right
   * of somebody who looks that way.
   */
  readonly inward: Vec2;
  readonly along: Vec2;
}

function courseOf({ from, to }: LineMark): Course {
  const way = plus(to, from, -1);
  const length = Math.hypot(...way);
  const middle = plus(from, way, 0.5);
  const across: Vec2 = [way[1] / length, -way[0] / length];
  const inward = times(across, dot(middle, across) < 0 ? 1 : -1);
  return { middle, length, along: toTheRight(inward), inward };
}

/** The tape of a line. */
export function tapeOf(line: LineMark): Patch[] {
  const { middle, length, along, inward } = courseOf(line);
  const strip = (half: number, look: Patch['look']): Patch => ({
    middle,
    right: times(along, length / 2),
    up: times(inward, half),
    look,
  });
  if (line.label !== 'finish') return [strip(TAPE, 'white'), strip(MIDDLE, 'black')];
  const columns = Math.round(length / SQUARE);
  const wide = length / columns;
  const squares = Array.from({ length: columns }, (_, i): Patch => {
    const start = plus(middle, along, (i + 0.5 - columns / 2) * wide);
    return {
      middle: plus(start, inward, i % 2 === 0 ? SQUARE / 2 : -SQUARE / 2),
      right: times(along, wide / 2),
      up: times(inward, SQUARE / 2),
      look: 'black',
    };
  });
  return [strip(SQUARE, 'white'), ...squares];
}

/** The four ways in which a word can lie beside its line, as the direction of reading. */
export function directionsFor(line: LineMark): readonly Vec2[] {
  const { along, inward } = courseOf(line);
  return [along, inward, times(along, -1), times(inward, -1)];
}

/** Somebody who looks at a word from another side by no more than this turns nothing, as a cosine. */
const CLEARLY = 0.2;

/** Which of the ways is upright for somebody whose right hand points there. */
export function readableFrom(right: Vec2, ways: readonly Vec2[], now: number | null): number {
  const best = ways.reduce((a, way, i) => (dot(way, right) > dot(ways[a]!, right) ? i : a), 0);
  if (now === null) return best;
  return dot(ways[best]!, right) > dot(ways[now]!, right) + CLEARLY ? best : now;
}

/**
 * The word between its line and the bumper. Whoever drives out sees START behind its line and TURN
 * before it: a robot that stops at that word has not gone too far. `width` is that of the word at a
 * height of one metre.
 */
export function wordOf(line: LineMark, reading: Vec2, width: number): Patch {
  const { middle, inward } = courseOf(line);
  const isAlong = Math.abs(dot(reading, inward)) < 0.5;
  const height = isAlong ? CAPITALS : Math.min(CAPITALS, LONGEST[line.label] / width);
  const half = [(height * width) / 2, height / 2] as const;
  const edge = line.label === 'finish' ? SQUARE : TAPE;
  return {
    middle: plus(middle, inward, edge + GAP + (isAlong ? half[1] : half[0])),
    right: times(reading, half[0]),
    // Seen from above, a quarter turn to the left of the direction of reading.
    up: [half[1] * reading[1], -half[1] * reading[0]],
    look: line.label,
  };
}

/** Width of the tape around a goal, and length of its corners, as shares of the shorter edge. */
const CORNER = { width: 0.085, least: 0.004, most: 0.045, length: 0.34, longest: 0.26 } as const;
/** An area from this size on is a part of the field, with walls, tapes or the bumper around it. */
const LARGE = 0.4;

export const isLarge = ({ minX, maxX, minZ, maxZ }: FloorRect): boolean =>
  Math.min(maxX - minX, maxZ - minZ) > LARGE;

/**
 * Corners of tape that show a goal. Their edge is its border. Around a piece they lie outside, so
 * that the piece hides nothing, and in a large area inside, where the mat is free.
 */
export function cornersOf(area: FloorRect): Patch[] {
  const { minX, maxX, minZ, maxZ } = area;
  const short = Math.min(maxX - minX, maxZ - minZ);
  const isInside = isLarge(area);
  const wide = clamp(CORNER.width * short, CORNER.least, CORNER.most);
  const long = Math.min(CORNER.length * short, CORNER.longest);
  return ([minX, maxX] as const).flatMap((x) =>
    ([minZ, maxZ] as const).flatMap((z): Patch[] => {
      const inX = x === minX ? 1 : -1;
      const inZ = z === minZ ? 1 : -1;
      // The outer corner of the tape.
      const [cornerX, cornerZ] = isInside ? [x, z] : [x - inX * wide, z - inZ * wide];
      const flat = (sizeX: number, sizeZ: number, fromZ = 0): Patch => ({
        middle: [cornerX + (inX * sizeX) / 2, cornerZ + inZ * (fromZ + sizeZ / 2)],
        right: [sizeX / 2, 0],
        up: [0, -sizeZ / 2],
        look: 'white',
      });
      return [flat(long + wide, wide), flat(wide, long, wide)];
    }),
  );
}

/** A goal in a container lies on its bottom. */
export const heightUnder = (isInContainer: boolean): number =>
  isInContainer ? CONTAINER.floor : 0;
