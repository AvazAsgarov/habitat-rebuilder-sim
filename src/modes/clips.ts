/** What is worth watching again. Plain data: the same match always gives the same clips. */
import type { Vec3 } from '../shared/math';
import type { Team } from '../spec/field';
import type { RuleId } from '../spec/rules';
import type { Moment } from './types';

export interface Clip {
  readonly kind: Moment['kind'];
  readonly team: Team;
  readonly rule: RuleId | null;
  readonly points: number;
  /** All three on the clock of the recording: the picture stops at `time`. */
  readonly time: number;
  readonly from: number;
  readonly to: number;
  readonly at: Vec3 | null;
}

/** First and last moment of a recording, in seconds. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

export const clipsOf = (_moments: readonly Moment[], _recording: Span): readonly Clip[] => [];
