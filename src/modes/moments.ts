/** Turns scores and penalties into the moments that the picture, the sounds and the menus show. */
import type { RuleEvent, TeamScore } from '../rules/types';
import { TEAMS, type Team } from '../spec/field';
import { SettledScore } from './settled-score';
import type { Moment, Scores } from './types';

export class MomentWatcher {
  private readonly settled = new Map<Team, SettledScore>();
  private leader: Team | null = null;

  /** The present scores without their trembling. They change together with the moments. */
  get scores(): Scores {
    return Object.fromEntries([...this.settled].map(([team, { score }]) => [team, score]));
  }

  /**
   * What counts at the first call is not news, such as a tree that stands there from the start. With
   * `final`, the match is over and no change waits any longer.
   */
  update(scores: Scores, penalties: readonly RuleEvent[], time: number, final = false): Moment[] {
    const isStart = this.settled.size === 0;
    const news = penalties.map(penaltyMoment);
    const totals = new Map<Team, number>();
    for (const score of scoresOf(scores)) {
      const settled = this.settled.get(score.team) ?? new SettledScore(score);
      this.settled.set(score.team, settled);
      news.push(...settled.update(score, time, final));
      totals.set(score.team, settled.score.total);
    }
    const ahead = teamAhead(totals);
    if (!ahead || ahead === this.leader) return news;
    this.leader = ahead;
    if (!isStart) news.push({ kind: 'lead', team: ahead, points: 0, rule: null, at: null, time });
    return news;
  }
}

const scoresOf = (scores: Scores): TeamScore[] => TEAMS.flatMap((team) => scores[team] ?? []);

const penaltyMoment = ({ team, points, rule, at, time }: RuleEvent): Moment => ({
  kind: 'penalty',
  team,
  points,
  rule,
  at,
  time,
});

/**
 * The team with more points than the other and more than none. Without the second half, every loose
 * piece in the first seconds would change who leads.
 */
function teamAhead(totals: ReadonlyMap<Team, number>): Team | null {
  const [first, second] = [...totals].sort(([, a], [, b]) => b - a);
  return first && second && first[1] > second[1] && first[1] > 0 ? first[0] : null;
}
