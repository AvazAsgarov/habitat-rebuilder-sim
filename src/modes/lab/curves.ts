/** What several matches with the same plan have in common, second by second. */
import type { Second } from './run-plan';

/** The match in the middle, and the best and the worst one, at one second. */
export interface CurvePoint {
  readonly low: number;
  readonly middle: number;
  readonly high: number;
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
    const totals = matches.flatMap((seconds) => seconds[at]?.total ?? []);
    return { low: Math.min(...totals), middle: middleOf(totals), high: Math.max(...totals) };
  });
}
