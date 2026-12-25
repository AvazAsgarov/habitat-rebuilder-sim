import type { RuleEvent, TeamScore } from '../rules/types';
import { otherTeam, type Team } from '../spec/field';
import type { Pace } from '../control/types';
import type { MatchResult, Scores, SessionOptions } from './types';

type Extras = { readonly [Key in 'damage' | 'drill']?: MatchResult[Key] | null };

/** What is left of a match when it is over. */
export function makeResult(
  options: SessionOptions & { readonly pace: Pace },
  { seconds, rewinds }: Pick<MatchResult, 'seconds' | 'rewinds'>,
  { scores, log }: { readonly scores: Scores; readonly log: readonly RuleEvent[] },
  /** What only some matches have. */
  { damage, drill }: Extras = {},
): MatchResult {
  const { modeId, robotId, level, pace, team, seed, treeValue, opponent } = options;
  const of = (side: Team): { readonly score: TeamScore; readonly log: readonly RuleEvent[] } => {
    const score = scores[side]!;
    // The pieces were judged a moment after the end, but they count for the end.
    const items = score.items.map((item) => ({ ...item, time: seconds }));
    return { score: { ...score, items }, log: log.filter((event) => event.team === side) };
  };
  const other = otherTeam(team);
  return {
    modeId,
    robotId,
    level,
    pace,
    team,
    seed,
    treeValue,
    seconds,
    rewinds,
    ...of(team),
    ...(opponent && { opponent: { ...opponent, team: other, ...of(other) } }),
    ...(damage && { damage }),
    ...(drill && { drill }),
  };
}
