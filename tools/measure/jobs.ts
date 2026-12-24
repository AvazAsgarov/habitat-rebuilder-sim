/** What the child processes do, and what they answer. */
import type { Skill } from '../../src/control/autopilot';

export interface MatchJob {
  readonly type: 'match';
  readonly robotId: string;
  readonly player: 'expert' | 'learner';
  readonly skill: Skill;
  readonly seed: number;
}

/** Finds out how far beside a piece the hand may come down in one pickup of the recipe. */
export interface MissJob {
  readonly type: 'miss';
  readonly robotId: string;
  /** Position of the trip in the recipe, and of the pickup in the trip. */
  readonly trip: number;
  readonly take: number;
}

export type Job = MatchJob | MissJob;

export interface MatchNumbers {
  readonly points: number;
  readonly trees: number;
  /** Penalties of all kinds: zero or negative. */
  readonly penalties: number;
  /** Seconds, trips and keys of each finished tree. */
  readonly built: readonly {
    readonly seconds: number;
    readonly trips: number;
    readonly keys: number;
  }[];
  /** What went wrong, and how often. */
  readonly mishaps: Readonly<Record<string, number>>;
}

export type Answer =
  | { readonly job: MatchJob; readonly match: MatchNumbers }
  | { readonly job: MissJob; readonly allowed: number };
