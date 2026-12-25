/** Everything the referee says during one match: the scores, the penalties and what is worth showing. */
import { Referee } from '../rules';
import type { RuleEvent } from '../rules/types';
import type { PieceState, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import type { TreeValue } from '../spec/rules';
import { MomentWatcher } from './moments';
import type { Moment, Scores } from './types';

/** Seconds between two counts of the score. A penalty is counted at once. */
const COUNT_SECONDS = 0.05;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

export interface News {
  readonly events: readonly RuleEvent[];
  readonly moments: readonly Moment[];
}

export class Scoreboard {
  /** The scores if the match ended now, as soon as they last. */
  scores: Scores;
  /** Penalties of all teams during play, in the order they happened. */
  readonly log: RuleEvent[] = [];
  private readonly referee: Referee;
  /** Starts with the first count: before the first step of the physics nothing touches anything. */
  private readonly watcher = new MomentWatcher();
  private readonly teams: readonly Team[];
  private countedAt: number;
  private events: RuleEvent[] = [];
  private moments: Moment[] = [];

  constructor(state: WorldState, treeValue: TreeValue) {
    this.referee = new Referee({ treeValue });
    this.teams = state.robots.map(({ team }) => team);
    this.scores = this.judge(state);
    this.countedAt = state.time;
  }

  /** Shows the referee one step of play. Returns the penalties that count now. */
  watch(state: WorldState): readonly RuleEvent[] {
    const events = this.referee.update(state);
    this.log.push(...events);
    this.events.push(...events);
    const due = state.time - this.countedAt >= COUNT_SECONDS - SMALL;
    if (due || events.length > 0) this.count(state, state.time, events);
    return events;
  }

  /** After the end: no more penalties, but falling pieces still change the score of that `time`. */
  settle(state: WorldState, time: number, final: boolean): void {
    const due = state.time - this.countedAt >= COUNT_SECONDS - SMALL;
    if (due || final) this.count(state, time, [], final);
  }

  announce(moment: Moment): void {
    this.moments.push(moment);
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

  private count(
    state: WorldState,
    time: number,
    penalties: readonly RuleEvent[],
    final = false,
  ): void {
    const clock = { now: state.time, time };
    this.moments.push(...this.watcher.update(this.judge(state), penalties, clock, final));
    this.scores = this.watcher.scores;
    this.countedAt = state.time;
  }

  private judge(state: WorldState): Scores {
    return Object.fromEntries(this.teams.map((team) => [team, this.referee.score(state, team)]));
  }
}
