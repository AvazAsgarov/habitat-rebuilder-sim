/** Watches the world and counts. It sees positions and contacts, never the physics engine. */
import type { WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import type { RuleId } from '../spec/rules';
import { buildingOf, type Building } from './building';
import { ruleEvent } from './event';
import { judgeState } from './final-state';
import { heldBy, isShut } from './hands';
import { keptBy, looseOn } from './places';
import { startMemory, watchRobot, type PlayMemory } from './play';
import { follow, noEncounter, type Encounter } from './play/encounter';
import { looseAtTheEnd } from './play/loose';
import { StateView } from './state-view';
import type { RefereeOptions, RuleEvent, TeamScore } from './types';

/**
 * All that the referee knows from the moments before. Plain data: it can be cloned, sent to another
 * thread or written as JSON. Only the version that made it is sure to understand it.
 */
export type RefereeMemory = {
  /** Penalty points from play. */
  readonly played: Record<Team, number>;
  /** How often each team has been charged by each rule. */
  readonly counts: Record<Team, Partial<Record<RuleId, number>>>;
  /** What the two robots do to each other. */
  readonly encounter: Encounter;
  readonly rules: Record<Team, PlayMemory>;
};

/** Seconds. Everything that has to last for a rule has lasted by then. */
const BEFORE = 10;

export class Referee {
  private memory: RefereeMemory = {
    played: { blue: 0, red: 0 },
    counts: { blue: {}, red: {} },
    encounter: noEncounter(),
    rules: { blue: startMemory(), red: startMemory() },
  };
  private latest: StateView | null = null;

  constructor(private readonly options: RefereeOptions) {}

  /**
   * The match has gone on for a while before this first state. What lasts already has been charged
   * then, and it is charged again only when it ends and comes back.
   */
  joinAt(state: WorldState): void {
    this.update({ ...state, time: state.time - BEFORE, tick: state.tick - 2 });
    this.update({ ...state, tick: state.tick - 1 });
  }

  /** Shows the referee the next state during play. Returns the penalties that count now. */
  update(state: WorldState): RuleEvent[] {
    const view = this.view(state);
    const { played, counts, encounter, rules } = this.memory;
    follow(encounter, view);
    const events = state.robots.flatMap((robot) =>
      watchRobot(view, robot, rules[robot.team], encounter),
    );
    return events.map((event) => {
      const { team, rule, points } = event;
      const count = (counts[team][rule] ?? 0) + 1;
      counts[team][rule] = count;
      played[team] += points;
      return { ...event, count };
    });
  }

  /**
   * Shows the referee what still rolls after the end. Nobody is charged for play any more, but it has
   * to know who brought a piece.
   */
  watchEnd(state: WorldState): void {
    follow(this.memory.encounter, this.view(state));
  }

  /**
   * The score if the match ended in this state, with all penalties of play so far. Whoever stopped it
   * by hand had no last second in which to put a piece down.
   */
  score(state: WorldState, team: Team, isTimeUp = true): TeamScore {
    const items = [...this.judge(state, team), ...this.judgeEnd(state, team, isTimeUp)];
    return this.sum(team, items);
  }

  /**
   * The same during play, without what only the end can say. A piece in the hand is on its way, and a
   * fourth loose one costs nothing before it has lain there for a second.
   */
  scoreSoFar(state: WorldState, team: Team): TeamScore {
    return this.sum(team, this.judge(state, team));
  }

  private judge(state: WorldState, team: Team): RuleEvent[] {
    return judgeState(this.view(state), team, this.options.treeValue, this.given(team));
  }

  private judgeEnd(state: WorldState, team: Team, isTimeUp: boolean): RuleEvent[] {
    const view = this.view(state);
    const robot = state.robots.find((one) => one.team === team);
    if (!robot) return [];
    const kept = isTimeUp ? keptBy(view, robot) : [];
    return [
      ...kept.map((id) => ruleEvent(view, 'P-HELD', team, [id])),
      ...looseAtTheEnd(view, team, this.memory.rules[team].loose, this.loosePieces(state, team)),
    ];
  }

  private sum(team: Team, items: readonly RuleEvent[]): TeamScore {
    let earned = 0;
    let endPenalties = 0;
    for (const { points } of items) {
      if (points > 0) earned += points;
      else endPenalties += points;
    }
    const playPenalties = this.memory.played[team];
    return {
      team,
      earned,
      endPenalties,
      playPenalties,
      total: earned + endPenalties + playPenalties,
      trees: items.filter((item) => item.rule === 'S-CONE').length,
      items,
    };
  }

  heldPieces(state: WorldState, team: Team): Set<number> {
    return heldBy(this.view(state), team);
  }

  loosePieces(state: WorldState, team: Team): number[] {
    return looseOn(this.view(state), team, this.given(team));
  }

  building(state: WorldState, team: Team): Building {
    return buildingOf(this.view(state), team, this.loosePieces(state, team));
  }

  isHandShut(state: WorldState, team: Team): boolean {
    return isShut(this.view(state), team);
  }

  private given(team: Team): readonly number[] {
    return this.memory.encounter.parties[team].gifts.given;
  }

  /** Save it together with the world: the two belong to the same moment. */
  save(): RefereeMemory {
    return structuredClone(this.memory);
  }

  /** Goes on from a saved moment, whatever this referee has seen before. */
  restore(memory: RefereeMemory): void {
    this.memory = structuredClone(memory);
    // The world may show other things at a tick that was seen already.
    this.latest = null;
  }

  /** The same state is often asked about several times in a row. */
  private view(state: WorldState): StateView {
    const known = this.latest;
    // A world may write its next state into the same object, so the tick has to match too.
    if (known?.state === state && known.tick === state.tick) return known;
    return (this.latest = new StateView(state));
  }
}
