/** Turns scores and penalties into the moments that the picture, the sounds and the menus show. */
import type { RuleEvent, TeamScore } from '../rules/types';
import { TEAMS, type Team } from '../spec/field';
import { SettledScore, type Clock, type SettledMemory } from './settled-score';
import type { Moment, Scores } from './types';

export interface WatcherMemory {
  readonly settled: Readonly<Partial<Record<Team, SettledMemory>>>;
  readonly leader: Team | null;
}

export class MomentWatcher {
  private readonly settled = new Map<Team, SettledScore>();
  private leader: Team | null = null;

  save(): WatcherMemory {
    const settled = [...this.settled].map(([team, score]) => [team, score.save()]);
    return { settled: Object.fromEntries(settled), leader: this.leader };
  }

  restore({ settled, leader }: WatcherMemory): void {
    this.settled.clear();
    for (const team of TEAMS) {
      const memory = settled[team];
      if (memory) this.settled.set(team, SettledScore.from(memory));
    }
    this.leader = leader;
  }

  /** The present scores without their trembling. They change together with the moments. */
  get scores(): Scores {
    return Object.fromEntries([...this.settled].map(([team, { score }]) => [team, score]));
  }

  /**
   * What counts at the first call is not news, such as a tree that stands there from the start. With
   * `final`, the match is over and no change waits any longer. A penalty brings along everything
   * else that has changed for its team, so that the total is one that the referee gave.
   */
  update(scores: Scores, penalties: readonly RuleEvent[], clock: Clock, final = false): Moment[] {
    const { now, time } = clock;
    const isStart = this.settled.size === 0;
    const news = penalties.map(penaltyMoment);
    const totals = new Map<Team, number>();
    for (const score of scoresOf(scores)) {
      const settled = this.settled.get(score.team) ?? new SettledScore(score);
      this.settled.set(score.team, settled);
      const isCharged = penalties.some(({ team }) => team === score.team);
      news.push(...settled.update(score, clock, final || isCharged));
      totals.set(score.team, settled.score.total);
    }
    const ahead = teamAhead(totals);
    if (!ahead || ahead === this.leader) return news;
    // The shown totals are late, so the other team may have caught up already.
    if (teamAhead(new Map(scoresOf(scores).map(({ team, total }) => [team, total]))) !== ahead) {
      return news;
    }
    this.leader = ahead;
    if (!isStart) {
      const nothing = { points: 0, rule: null, at: null, pieces: [] };
      news.push({ kind: 'lead', team: ahead, ...nothing, time, since: now });
    }
    return news;
  }
}

const scoresOf = (scores: Scores): TeamScore[] => TEAMS.flatMap((team) => scores[team] ?? []);

const penaltyMoment = (event: RuleEvent): Moment => ({
  kind: 'penalty',
  team: event.team,
  points: event.points,
  rule: event.rule,
  at: event.at,
  pieces: event.pieces,
  time: event.time,
  // The clock of the match and that of the recording are the same during play.
  since: event.time,
  ...(event.onBumper && { onBumper: true }),
  ...(event.inLane && { inLane: true }),
  ...(event.byPush && { byPush: true }),
});

/**
 * The team with more points than the other and more than none. Without the second half, every loose
 * piece in the first seconds would change who leads.
 */
function teamAhead(totals: ReadonlyMap<Team, number>): Team | null {
  const [first, second] = [...totals].sort(([, a], [, b]) => b - a);
  return first && second && first[1] > second[1] && first[1] > 0 ? first[0] : null;
}
