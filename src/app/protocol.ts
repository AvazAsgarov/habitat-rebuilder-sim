/** Messages between the page and the physics worker. */
import type { Action, Pace } from '../control/types';
import type { Review } from '../modes/clips';
import type { Violation } from '../modes/judging';
import type { SessionOptions, SessionStatus, SessionUpdate } from '../modes/types';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';

/** What the keys of one person ask for, or of two who share a robot. */
export interface Hands {
  readonly held: readonly Action[];
  readonly pressed: readonly Action[];
}

export type ToWorker =
  | { readonly type: 'start'; readonly options: SessionOptions }
  /** One for each robot that people drive, the first player's in front. */
  | { readonly type: 'input'; readonly hands: readonly Hands[] }
  | { readonly type: 'pause'; readonly paused: boolean }
  /** Without a team it is for the first player. */
  | { readonly type: 'pace'; readonly pace: Pace; readonly team?: Team }
  /** For one player alone. Two people hold a key for it, among their hands. */
  | { readonly type: 'rescue' }
  /** Ends the match early and counts the score. */
  | { readonly type: 'finish' }
  /**
   * Goes back at least five seconds, or to the start. Also while the match is paused, and again and
   * again. Not in every mode: `SessionStatus.canRewind`.
   */
  | { readonly type: 'rewind' }
  /** What can be watched again. The match stays until the next start or stop, also after its result. */
  | { readonly type: 'review' }
  /** One picture of the recording, for a time in seconds on its clock. */
  | { readonly type: 'look'; readonly time: number }
  | { readonly type: 'stop' };

/**
 * Every input and every rewind is answered by exactly one update, a review by one review and a look
 * by one scene. Without a match the answer to all of them is one idle. After the result and during a
 * pause an input is answered by idle as well, and everything else as always. A match that nobody
 * drives needs no input: it runs ahead by itself, and says a few times in a second how far it is.
 */
export type FromWorker =
  | {
      readonly type: 'ready';
      readonly setup: WorldSetup;
      readonly options: SessionOptions;
      /** How it stands before the first step. The clock starts with the first input. */
      readonly first: SessionUpdate;
    }
  | {
      readonly type: 'update';
      readonly update: SessionUpdate;
      /** More steps are due already: send the next input at once, not with the next picture. */
      readonly isBehind: boolean;
      /**
       * For two seconds or longer, this computer has lost more than a tenth of the match time. The
       * match is still fair, but it runs in slow motion, and a quiet note should say so.
       */
      readonly isSlow: boolean;
    }
  /**
   * The recording ends later than the match clock, because the pieces come to rest after the end.
   */
  | ({ readonly type: 'review' } & Review)
  | {
      readonly type: 'truth';
      /** What there is to call so far. */
      readonly log: readonly Violation[];
      /** What looks like a mistake and is none: a rescue inside the own Starting Plot. */
      readonly free: readonly Violation[];
      /** Up to this time nothing in the log changes any more. Infinite after the end. */
      readonly known: number;
      /** The last moment of the recording, once the match is over. */
      readonly end: number | null;
    }
  | {
      readonly type: 'scene';
      /** The time that was asked for, or the nearest end of the recording. */
      readonly time: number;
      readonly scene: SceneFrame;
      /** Clock, points and hand at that time, as the display showed them. */
      readonly status: SessionStatus;
    }
  | { readonly type: 'idle' }
  | { readonly type: 'error'; readonly message: string };
