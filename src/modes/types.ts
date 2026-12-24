import type { BotSkill } from '../control/bot/types';
import type { AssistLevel, Pace } from '../control/types';
import type { RuleEvent, TeamScore } from '../rules/types';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import type { RuleId, TreeValue } from '../spec/rules';
import type { Vec3 } from '../shared/math';

/** A way to play. A new mode is one folder in src/modes plus one line in src/modes/list.ts. */
export interface ModeDefinition {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly teaches: string;
  /** Null plays without a clock. */
  readonly seconds: number | null;
  /** A second robot is on the field, driven by a bot. */
  readonly opponent?: 'bot';
  createSetup(options: SetupOptions): WorldSetup;
}

export interface SetupOptions {
  readonly seed: number;
  readonly robotId: string;
  readonly team: Team;
  /** Used by modes with an opponent only. */
  readonly opponent?: OpponentOptions;
}

export interface OpponentOptions {
  readonly robotId: string;
  readonly skill: BotSkill;
}

export interface SessionOptions extends SetupOptions {
  readonly modeId: string;
  readonly level: AssistLevel;
  /** Full pace if it is missing. */
  readonly pace?: Pace;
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

/**
 * Something worth showing the moment it happens. Points gained and lost follow the referee's present
 * score, so a tree that falls over takes its points back.
 */
export interface Moment {
  readonly kind:
    | 'gain'
    | 'loss'
    /** A penalty during play. */
    | 'penalty'
    /** This team went ahead. */
    | 'lead'
    /** The last half minute begins. */
    | 'last-seconds';
  readonly team: Team;
  /** Points of this moment, negative for a loss or a penalty, 0 without points. */
  readonly points: number;
  readonly rule: RuleId | null;
  /** Where it happened, if it has a place. */
  readonly at: Vec3 | null;
  /** Match time in seconds. */
  readonly time: number;
}

export interface OpponentResult extends OpponentOptions {
  readonly team: Team;
  readonly score: TeamScore;
  readonly log: readonly RuleEvent[];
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
  /** Set in modes with an opponent. */
  readonly opponent?: OpponentResult;
}

export interface SessionUpdate {
  readonly status: SessionStatus;
  readonly scene: SceneFrame;
  /** Penalties since the previous update. */
  readonly events: readonly RuleEvent[];
  /** What happened since the previous update, for effects and sounds. */
  readonly moments: readonly Moment[];
  /** Set once, when the phase becomes finished. */
  readonly result: MatchResult | null;
}
