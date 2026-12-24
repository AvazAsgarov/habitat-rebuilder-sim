/** Who won a match against an opponent, by how much, and what decided it. */
import type { RuleEvent, TeamScore } from '../rules/types';
import type { Team } from '../spec/field';
import type { PenaltyId, TreeValue } from '../spec/rules';
import type { MatchResult } from './types';

/** Finished trees, blocks that are not part of one, or the penalties of one rule. */
export type Cause = 'trees' | 'blocks' | PenaltyId;

/** One thing that moved the two scores apart. */
export interface Reason {
  readonly cause: Cause;
  /** How many trees, blocks or penalties each team had. */
  readonly count: Readonly<Record<Team, number>>;
  /** What they were worth to each team, negative for penalties. */
  readonly points: Readonly<Record<Team, number>>;
  /** The team that came off better here, and by how many points. */
  readonly favours: Team;
  readonly gap: number;
}

export interface Outcome {
  /** Null after a draw. */
  readonly winner: Team | null;
  /** Points between the two teams. */
  readonly margin: number;
  /**
   * Everything that differed. What helped the winner comes first, the biggest gap in front, so the
   * first one decided the match. After a draw they are only sorted by size.
   */
  readonly reasons: readonly Reason[];
}

interface Side {
  readonly score: TeamScore;
  readonly log: readonly RuleEvent[];
}
type Share = readonly [count: number, points: number];

const NOTHING: Share = [0, 0];

/** Null for a match without an opponent. */
export function outcomeOf(result: MatchResult): Outcome | null {
  const { opponent, team, treeValue } = result;
  if (!opponent) return null;
  const [blue, red]: readonly [Side, Side] =
    team === 'blue' ? [result, opponent] : [opponent, result];
  const lead = blue.score.total - red.score.total;
  const winner = lead === 0 ? null : lead > 0 ? 'blue' : 'red';
  const helpsWinner = ({ favours }: Reason): number => Number(favours === winner);
  const reasons = compare(shares(blue, treeValue), shares(red, treeValue)).sort(
    (a, b) => helpsWinner(b) - helpsWinner(a) || b.gap - a.gap,
  );
  return { winner, margin: Math.abs(lead), reasons };
}

/** Splits a score by cause. The points of all causes add up to the total. */
function shares({ score, log }: Side, treeValue: TreeValue): Map<Cause, Share> {
  const { trees, earned, items } = score;
  const blocks = items.filter(({ rule }) => rule === 'S-BLOCK1' || rule === 'S-BLOCK2').length;
  const split = new Map<Cause, Share>([
    ['trees', [trees, trees * treeValue]],
    ['blocks', [blocks - 2 * trees, earned - trees * treeValue]],
  ]);
  for (const { rule, points } of [...items, ...log]) {
    if (points >= 0) continue;
    const [count, sum] = split.get(rule as PenaltyId) ?? NOTHING;
    split.set(rule as PenaltyId, [count + 1, sum + points]);
  }
  return split;
}

function compare(blue: ReadonlyMap<Cause, Share>, red: ReadonlyMap<Cause, Share>): Reason[] {
  return [...new Set([...blue.keys(), ...red.keys()])].flatMap((cause): Reason[] => {
    const [blueCount, bluePoints] = blue.get(cause) ?? NOTHING;
    const [redCount, redPoints] = red.get(cause) ?? NOTHING;
    const gap = bluePoints - redPoints;
    if (gap === 0) return [];
    const count = { blue: blueCount, red: redCount };
    const points = { blue: bluePoints, red: redPoints };
    return [{ cause, count, points, favours: gap > 0 ? 'blue' : 'red', gap: Math.abs(gap) }];
  });
}
