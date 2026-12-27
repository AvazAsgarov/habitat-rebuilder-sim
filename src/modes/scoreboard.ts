/** Everything the referee says during one match: the scores, the penalties and what is worth showing. */
import { Referee, type Building, type RefereeMemory } from '../rules';
import type { RuleEvent, TeamScore } from '../rules/types';
import type { PieceState, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import type { TreeValue } from '../spec/rules';
import { MomentWatcher, type WatcherMemory } from './moments';
import type { Moment, Scores } from './types';

/** Seconds between two counts of the score. A penalty is counted at once. */
const COUNT_SECONDS = 0.05;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

interface News {
  readonly events: readonly RuleEvent[];
  readonly moments: readonly Moment[];
}

/** Plain data in which nothing changes any more. */
export interface ScoreboardMemory {
  readonly referee: RefereeMemory;
  readonly watcher: WatcherMemory;
  readonly scores: Scores;
  readonly countedAt: number;
  readonly log: readonly RuleEvent[];
  readonly history: readonly Moment[];
}

export class Scoreboard {
  /** The scores if the match ended now, as soon as they last. */
  scores: Scores;
  /** Penalties of all teams during play, in the order they happened. */
  log: readonly RuleEvent[] = [];
  /** All moments so far. */
  history: readonly Moment[] = [];
  private readonly referee: Referee;
  /** Starts with the first count: before the first step of the physics nothing touches anything. */
  private readonly watcher = new MomentWatcher();
  private readonly teams: readonly Team[];
  private countedAt: number;
  private events: RuleEvent[] = [];
  private moments: Moment[] = [];

  constructor(
    state: WorldState,
    treeValue: TreeValue,
    /** In most drills they decide nothing, and many of those end with a piece in the hand. */
    private readonly pointsDecide = true,
    /** The match has begun long before this state. */
    goesOn = false,
  ) {
    this.referee = new Referee({ treeValue });
    if (goesOn) this.referee.joinAt(state);
    this.teams = state.robots.map(({ team }) => team);
    this.scores = this.judge(state);
    this.countedAt = state.time;
  }

  /** Shows the referee one step of play. Returns the penalties that count now. */
  watch(state: WorldState): readonly RuleEvent[] {
    const events = this.referee.update(state);
    if (events.length > 0) this.log = [...this.log, ...events];
    this.events.push(...events);
    const due = state.time - this.countedAt >= COUNT_SECONDS - SMALL;
    if (due || events.length > 0) this.show(this.judge(state), state, state.time, events);
    return events;
  }

  /**
   * After the end: no more penalties, but falling pieces still change the score of that `time`. A
   * match that somebody stopped before 0:00 forgives what is still in the hand.
   */
  settle(state: WorldState, time: number, final: boolean, isTimeUp = true): void {
    this.referee.watchEnd(state);
    const due = state.time - this.countedAt >= COUNT_SECONDS - SMALL;
    if (!due && !final) return;
    const scores = this.judge(state, (team) =>
      this.pointsDecide
        ? this.referee.score(state, team, isTimeUp)
        : this.referee.scoreSoFar(state, team),
    );
    this.show(scores, state, time, [], final);
  }

  announce(...moments: Moment[]): void {
    if (moments.length > 0) this.history = [...this.history, ...moments];
    this.moments.push(...moments);
  }

  save(): ScoreboardMemory {
    const { referee, watcher, scores, countedAt, log, history } = this;
    return {
      referee: referee.save(),
      watcher: watcher.save(),
      scores,
      countedAt,
      log,
      history,
    };
  }

  /** Nobody will hear any more of what happened after the saved moment. */
  restore({ referee, watcher, scores, countedAt, log, history }: ScoreboardMemory): void {
    this.referee.restore(referee);
    this.watcher.restore(watcher);
    Object.assign(this, { scores, countedAt, log, history, events: [], moments: [] });
  }

  /** What happened since the last call. */
  takeNews(): News {
    const { events, moments } = this;
    this.events = [];
    this.moments = [];
    return { events, moments };
  }

  held(state: WorldState, team: Team): readonly PieceState[] {
    const held = this.referee.heldPieces(state, team);
    return state.pieces.filter(({ id }) => held.has(id));
  }

  loose(state: WorldState, team: Team): number {
    return this.referee.loosePieces(state, team).length;
  }

  building(state: WorldState, team: Team): Building {
    return this.referee.building(state, team);
  }

  isHandShut(state: WorldState, team: Team): boolean {
    return this.referee.isHandShut(state, team);
  }

  private show(
    scores: Scores,
    state: WorldState,
    time: number,
    penalties: readonly RuleEvent[],
    final = false,
  ): void {
    const clock = { now: state.time, time };
    this.announce(...this.watcher.update(scores, penalties, clock, final));
    this.scores = this.watcher.scores;
    this.countedAt = state.time;
  }

  private judge(
    state: WorldState,
    scoreOf = (team: Team): TeamScore => this.referee.scoreSoFar(state, team),
  ): Scores {
    return Object.fromEntries(this.teams.map((team) => [team, scoreOf(team)]));
  }
}
