/** What the child processes do, and what they answer. */
import type { Accuracy } from '../../src/control/autopilot';
import { getCourse } from '../../src/modes/testing/courses';
import { drillOptions } from '../../src/modes/testing/play-drill';
import type { SessionOptions } from '../../src/modes/types';
import type { Pace } from '../../src/control/types';
import type { Team } from '../../src/spec/field';

export interface MatchJob {
  readonly type: 'match';
  readonly robotId: string;
  readonly player: 'expert' | 'learner';
  readonly accuracy: Accuracy;
  readonly seed: number;
}

/** Plays a drill once. */
export interface DrillJob extends Omit<MatchJob, 'type'> {
  readonly type: 'drill';
  /** The id of the course: a drill, or one decision in a drill with situations. */
  readonly drill: string;
  readonly team: Team;
  readonly pace: Pace;
}

/** Finds out how far beside a piece the hand may come down in one pickup of the recipe. */
export interface MissJob {
  readonly type: 'miss';
  readonly robotId: string;
  /** Position of the trip in the recipe, and of the pickup in the trip. */
  readonly trip: number;
  readonly take: number;
}

export type Job = MatchJob | DrillJob | MissJob;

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
  /** The value is null when the run failed. The text says why, or what could be better. */
  | { readonly job: DrillJob; readonly value: number | null; readonly because: string }
  | { readonly job: MissJob; readonly allowed: number };

/** How the run of a job begins. */
export function startOf({ drill, robotId, team, pace, seed }: DrillJob): SessionOptions {
  const course = getCourse(drill);
  return drillOptions({ modeId: course.modeId, robotId, team, pace, seed: course.seedOf(seed) });
}
