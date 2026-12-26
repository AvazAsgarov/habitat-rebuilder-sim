/** What the matches of a tournament say together. One good match is luck. */
import type { Tournament } from '../../progress/types';
import type { PenaltyId } from '../../spec/rules';

export interface Lesson {
  readonly lowest: number;
  readonly highest: number;
  readonly average: number;
  /** The average without the worst match. The difference is what one bad match has cost. */
  readonly withoutWorst: number;
  /** The rule that cost most in all matches together, or null without a penalty. */
  readonly costliest: Cost | null;
}

export interface Cost {
  readonly rule: PenaltyId;
  /** Negative. */
  readonly points: number;
  /** In how many matches. */
  readonly matches: number;
}

/** Null before the first result. */
export function lessonOf({ rounds }: Pick<Tournament, 'rounds'>): Lesson | null {
  const results = rounds.flatMap(({ result }) => result ?? []);
  if (results.length === 0) return null;
  const points = results.map((result) => result.points);
  const sum = points.reduce((total, one) => total + one, 0);
  const lowest = Math.min(...points);
  const costs = new Map<PenaltyId, Cost>();
  for (const [rule, lost] of results.flatMap((result) => Object.entries(result.costs))) {
    const { points, matches } = costs.get(rule as PenaltyId) ?? { points: 0, matches: 0 };
    costs.set(rule as PenaltyId, {
      rule: rule as PenaltyId,
      points: points + lost,
      matches: matches + 1,
    });
  }
  return {
    lowest,
    highest: Math.max(...points),
    average: sum / points.length,
    withoutWorst: points.length > 1 ? (sum - lowest) / (points.length - 1) : lowest,
    costliest: [...costs.values()].reduce<Cost | null>(
      (worst, cost) => (worst && worst.points <= cost.points ? worst : cost),
      null,
    ),
  };
}
