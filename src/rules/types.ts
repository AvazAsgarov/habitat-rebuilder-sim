/** What the referee says: single entries, and the score of a team. */
import type { Vec3 } from '../shared/math';
import type { Team } from '../spec/field';
import type { RuleId, TreeValue } from '../spec/rules';

/** Something the referee counted. Titles, reasons and tips are in RULES (src/spec/rules.ts). */
export interface RuleEvent {
  readonly rule: RuleId;
  readonly team: Team;
  readonly points: number;
  /** Match time in seconds. */
  readonly time: number;
  /** Pieces involved, as indexes in WorldSetup.pieces. */
  readonly pieces: readonly number[];
  /** Where it happened. */
  readonly at: Vec3;
  /** Only for penalties during play: 2 when this is the team's second one by this rule. */
  readonly count?: number;
  /** A crossing with a wheel on the other half of the bumper. It has words of its own. */
  readonly onBumper?: true;
  /** A crossing beside the nursery, where only its green tape lies. It has words of its own, too. */
  readonly inLane?: true;
  /** Of a hit: it was a push without a crash. */
  readonly byPush?: true;
}

export interface TeamScore {
  readonly team: Team;
  /** Points earned by placed pieces and finished trees. */
  readonly earned: number;
  /** Penalties for the final state: zero or negative. */
  readonly endPenalties: number;
  /** Penalties during play: zero or negative. */
  readonly playPenalties: number;
  readonly total: number;
  /** Finished trees. */
  readonly trees: number;
  /**
   * One entry for each single point or penalty of the state at this moment. The entries of one stack
   * follow each other, its first block in front.
   */
  readonly items: readonly RuleEvent[];
}

export interface RefereeOptions {
  readonly treeValue: TreeValue;
}
