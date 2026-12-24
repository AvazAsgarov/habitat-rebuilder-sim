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

/** What a whole kind of points did for the winner. All penalties together are one kind. */
export interface Decision {
  readonly cause: 'trees' | 'blocks' | 'penalties';
  /** By how many points the winner came off better here. */
  readonly gap: number;
}

export interface Outcome {
  /** Null after a draw. */
  readonly winner: Team | null;
  /** Points between the two teams. */
  readonly margin: number;
  /**
   * What decided the match: the fewest things that make up the whole margin together, the biggest in
   * front. Without them the winner would not have won. Empty after a draw.
   */
  readonly decidedBy: readonly Decision[];
  /**
   * Everything that differed. What helped the winner comes first, the biggest gap in front. After a
   * draw they are only sorted by size. To say what decided the match, use `decidedBy`.
   */
  readonly reasons: readonly Reason[];
}

interface Side {
  readonly score: TeamScore;
  readonly log: readonly RuleEvent[];
}
type Share = readonly [count: number, points: number];

const NOTHING: Share = [0, 0];

/** Null for a match without an opponent, and for a drill: points decide nothing there. */
export function outcomeOf(result: MatchResult): Outcome | null {
  const { opponent, team, treeValue, drill } = result;
  if (!opponent || drill) return null;
  const [blue, red]: readonly [Side, Side] =
    team === 'blue' ? [result, opponent] : [opponent, result];
  const lead = blue.score.total - red.score.total;
  const winner = lead === 0 ? null : lead > 0 ? 'blue' : 'red';
  const helpsWinner = ({ favours }: Reason): number => Number(favours === winner);
  const reasons = compare(shares(blue, treeValue), shares(red, treeValue)).sort(
    (a, b) => helpsWinner(b) - helpsWinner(a) || b.gap - a.gap,
  );
  const margin = Math.abs(lead);
  return { winner, margin, decidedBy: winner ? decisions(reasons, winner, margin) : [], reasons };
}

/** Takes the biggest advantages of the winner until they make up the whole margin. */
function decisions(reasons: readonly Reason[], winner: Team, margin: number): Decision[] {
  const gaps = { trees: 0, blocks: 0, penalties: 0 };
  for (const { cause, favours, gap } of reasons) {
    const kind = cause === 'trees' || cause === 'blocks' ? cause : 'penalties';
    gaps[kind] += favours === winner ? gap : -gap;
  }
  const decided: Decision[] = [];
  let missing = margin;
  const kinds: Decision['cause'][] = ['trees', 'blocks', 'penalties'];
  for (const cause of kinds.sort((a, b) => gaps[b] - gaps[a])) {
    if (missing <= 0) break;
    decided.push({ cause, gap: gaps[cause] });
    missing -= gaps[cause];
  }
  return decided;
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
