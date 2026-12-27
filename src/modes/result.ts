/** What is left of a match when it is over. */
import type { RuleEvent } from '../rules/types';
import type { Damage } from '../sim/types';
import { otherTeam, type Team } from '../spec/field';
import type { Driven } from './drill';
import type { DrillResult, MatchResult, Scores, SessionOptions } from './types';
import type { Work } from './work';

/** What only some matches have. */
interface Extras {
  readonly damage?: Readonly<Partial<Record<Team, Damage>>>;
  readonly drill?: DrillResult;
  readonly work?: ReadonlyMap<Team, Work>;
}

export function makeResult(
  options: SessionOptions & Pick<Driven, 'pace' | 'paces'>,
  { seconds, rewinds }: Pick<MatchResult, 'seconds' | 'rewinds'>,
  { scores, log }: { readonly scores: Scores; readonly log: readonly RuleEvent[] },
  { damage = {}, drill, work }: Extras = {},
): MatchResult {
  const { modeId, robotId, level, pace, paces, team, seed, treeValue, opponent, crew } = options;
  const of = (side: Team): Pick<MatchResult, 'score' | 'log' | 'damage' | 'work'> => {
    const score = scores[side]!;
    // The pieces were judged a moment after the end, but they count for the end.
    const items = score.items.map((item) => ({ ...item, time: seconds }));
    const harm = damage[side];
    const done = work?.get(side);
    return {
      score: { ...score, items },
      log: log.filter((event) => event.team === side),
      ...(harm && { damage: { hardHits: harm.hardHits, worn: harm.worn } }),
      ...(done && { work: done }),
    };
  };
  const other = otherTeam(team);
  return {
    modeId,
    robotId,
    level,
    pace,
    ...(paces && { paces }),
    team,
    seed,
    treeValue,
    seconds,
    rewinds,
    ...of(team),
    ...(opponent && { opponent: { ...opponent, team: other, ...of(other) } }),
    ...(crew && { crew }),
    ...(drill && { drill }),
  };
}
