import type { WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import type { RuleId } from '../spec/rules';
import { judgeFinalState } from './final-state';
import { heldBy } from './hands';
import { looseOn } from './places';
import { watchRobot, type PlayRule } from './play';
import { follow, noEncounter } from './play/encounter';
import { StateView } from './state-view';
import type { RefereeOptions, RuleEvent, TeamScore } from './types';

/** Watches the world and counts. It sees positions and contacts, never the physics engine. */
export class Referee {
  private readonly watchers: Record<Team, readonly PlayRule[]> = {
    blue: watchRobot(),
    red: watchRobot(),
  };
  private readonly encounter = noEncounter();
  private readonly played: Record<Team, number> = { blue: 0, red: 0 };
  private readonly counts: Record<Team, Partial<Record<RuleId, number>>> = { blue: {}, red: {} };
  private latest: StateView | null = null;

  constructor(private readonly options: RefereeOptions) {}

  /** Shows the referee the next state during play. Returns the penalties that count now. */
  update(state: WorldState): RuleEvent[] {
    const view = this.view(state);
    const events: RuleEvent[] = [];
    follow(this.encounter, view);
    for (const robot of state.robots) {
      for (const watch of this.watchers[robot.team]) {
        const event = watch(view, robot, this.encounter);
        if (!event) continue;
        const { team, rule, points } = event;
        const count = (this.counts[team][rule] ?? 0) + 1;
        this.counts[team][rule] = count;
        this.played[team] += points;
        events.push({ ...event, count });
      }
    }
    return events;
  }

  /** The score if the match ended in this state, with all penalties of play so far. */
  score(state: WorldState, team: Team): TeamScore {
    const items = judgeFinalState(this.view(state), team, this.options.treeValue, this.given(team));
    let earned = 0;
    let endPenalties = 0;
    for (const { points } of items) {
      if (points > 0) earned += points;
      else endPenalties += points;
    }
    const playPenalties = this.played[team];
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

  private given(team: Team): readonly number[] {
    return this.encounter.parties[team].gifts.given;
  }

  /** The same state is often asked about several times in a row. */
  private view(state: WorldState): StateView {
    const known = this.latest;
    // A world may write its next state into the same object, so the tick has to match too.
    if (known?.state === state && known.tick === state.tick) return known;
    return (this.latest = new StateView(state));
  }
}
