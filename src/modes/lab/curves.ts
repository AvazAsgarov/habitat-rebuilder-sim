/** What several matches with the same plan have in common, second by second. */
import type { Second } from './run-plan';

/** The match in the middle, and the best and the worst one, at one second. */
export interface CurvePoint {
  readonly low: number;
  readonly middle: number;
  readonly high: number;
  /** In the middle of these matches, too. */
  readonly trees: number;
  readonly unfinished: number;
  readonly penalties: number;
}

/** The middle one of some numbers, or halfway between the two in the middle. */
export function middleOf(numbers: readonly number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return (sorted[Math.ceil(half) - 1]! + sorted[Math.floor(half)]!) / 2;
}

/** One point for each second that at least one match has reached. */
export function curveOf(matches: readonly (readonly Second[])[]): CurvePoint[] {
  const length = Math.max(0, ...matches.map(({ length }) => length));
  return Array.from({ length }, (_, at) => {
    const here = matches.flatMap((seconds) => seconds[at] ?? []);
    const totals = here.map(({ total }) => total);
    return {
      low: Math.min(...totals),
      middle: middleOf(totals),
      high: Math.max(...totals),
      trees: middleOf(here.map(({ trees }) => trees)),
      unfinished: middleOf(here.map(({ unfinished }) => unfinished)),
      penalties: middleOf(here.map(({ penalties }) => penalties)),
    };
  });
}
