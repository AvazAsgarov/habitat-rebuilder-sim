/** What several matches with the same plan have in common, second by second. */
import type { Second } from './run-plan';

/** The match in the middle at one second, and how far the best and the worst one lie apart. */
export interface CurvePoint {
  readonly low: number;
  readonly middle: number;
  readonly high: number;
  /** Of the match in the middle as well, so that the numbers of a row add up. */
  readonly trees: number;
  readonly unfinished: number;
  readonly penalties: number;
}

/**
 * Of two in the middle it is the lower one. Halfway between them lies a score that no match had, and
 * the higher one would promise too much.
 */
const inTheMiddle = <T>(sorted: readonly T[]): T => sorted[Math.ceil(sorted.length / 2) - 1]!;

export const middleOf = (points: readonly number[]): number =>
  inTheMiddle([...points].sort((a, b) => a - b));

/** Matches with the same points differ in the rest, and which one was played first must not matter. */
const byPoints = (a: Second, b: Second): number =>
  a.total - b.total ||
  a.trees - b.trees ||
  a.penalties - b.penalties ||
  a.unfinished - b.unfinished;

/** One point for each second that at least one match has reached. */
export function curveOf(matches: readonly (readonly Second[])[]): CurvePoint[] {
  const length = Math.max(0, ...matches.map(({ length }) => length));
  return Array.from({ length }, (_, at) => {
    const here = matches.flatMap((seconds) => seconds[at] ?? []).sort(byPoints);
    const { total, trees, unfinished, penalties } = inTheMiddle(here);
    return {
      ...{ low: here[0]!.total, middle: total, high: here.at(-1)!.total },
      ...{ trees, unfinished, penalties },
    };
  });
}
