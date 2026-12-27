/** What several matches with the same plan have in common, second by second. */
import type { PlanRun, Second } from './run-plan';

/** What one match has at one second, and how far the best and the worst one lie apart there. */
export interface CurvePoint {
  readonly low: number;
  readonly high: number;
  /** All of these belong to one match, the one in the middle. So they add up. */
  readonly middle: number;
  readonly trees: number;
  readonly unfinished: number;
  readonly penalties: number;
}

export const totalOf = ({ result }: PlanRun): number => result.score.total;

/**
 * The match in the middle, by its final score. Of two in the middle it is the lower one: halfway
 * between them lies a score that no match had, and the higher one would promise too much. When
 * several matches have this score, it is the one on the first field.
 */
export function middleOf(runs: readonly PlanRun[]): PlanRun {
  const totals = runs.map(totalOf).sort((a, b) => a - b);
  const middle = totals[Math.ceil(totals.length / 2) - 1];
  return firstField(runs.filter((run) => totalOf(run) === middle))!;
}

/** Workers are not done in the order in which they began. */
export const firstField = <T extends { readonly seed: number }>(
  matches: readonly T[],
): T | undefined => [...matches].sort((a, b) => a.seed - b.seed)[0];

/** The curve of one match, with a point for each of its seconds, among all matches with its plan. */
export const curveOf = (
  shown: readonly Second[],
  all: readonly (readonly Second[])[],
): CurvePoint[] =>
  shown.map(({ total, trees, unfinished, penalties }, at) => {
    const totals = all.flatMap((seconds) => seconds[at]?.total ?? []);
    return {
      low: Math.min(...totals),
      high: Math.max(...totals),
      middle: total,
      trees,
      unfinished,
      penalties,
    };
  });
