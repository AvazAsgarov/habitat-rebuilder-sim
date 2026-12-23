import type { AssistLevel } from '../control/types';
import type { RuleEvent, TeamScore } from '../rules/types';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import type { TreeValue } from '../spec/rules';
import type { Vec3 } from '../shared/math';

/** A way to play. A new mode is one folder in src/modes plus one line in src/modes/index.ts. */
export interface ModeDefinition {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly teaches: string;
  /** Null plays without a clock. */
  readonly seconds: number | null;
  createSetup(options: SetupOptions): WorldSetup;
}

export interface SetupOptions {
  readonly seed: number;
  readonly robotId: string;
  readonly team: Team;
}

export interface SessionOptions extends SetupOptions {
  readonly modeId: string;
  readonly level: AssistLevel;
  readonly treeValue: TreeValue;
}

/** countdown (3 s) - running - settling (robots off, pieces come to rest) - finished */
export type SessionPhase = 'countdown' | 'running' | 'settling' | 'finished';

/** Everything the match display and the camera need, about 60 times a second. */
export interface SessionStatus {
  readonly phase: SessionPhase;
  /** Seconds left in the countdown, whole match time played, and seconds left (null: no clock). */
  readonly countdown: number;
  readonly elapsed: number;
  readonly remaining: number | null;
  /** The score if the match ended now. */
  readonly scores: Readonly<Partial<Record<Team, TeamScore>>>;
  readonly robot: {
    readonly team: Team;
    readonly speed: number;
    readonly current: number;
    readonly toolPoint: Vec3;
    readonly gripClosed: boolean;
    readonly carrying: number;
    readonly rescueIn: number | null;
    /** Loose pieces on the player's side: the fourth one costs 300. */
    readonly loose: number;
  };
}

export interface MatchResult {
  readonly modeId: string;
  readonly robotId: string;
  readonly level: AssistLevel;
  readonly team: Team;
  readonly seed: number;
  readonly treeValue: TreeValue;
  /** Seconds played. */
  readonly seconds: number;
  readonly score: TeamScore;
  /** Penalties during play, in the order they happened. */
  readonly log: readonly RuleEvent[];
}

export interface SessionUpdate {
  readonly status: SessionStatus;
  readonly scene: SceneFrame;
  /** Penalties since the previous update. */
  readonly events: readonly RuleEvent[];
  /** Set once, when the phase becomes finished. */
  readonly result: MatchResult | null;
}
