/** Messages between the page and the physics worker. */
import type { Action, Pace } from '../control/types';
import type { Clip } from '../modes/clips';
import type { Moment, SessionOptions, SessionStatus, SessionUpdate } from '../modes/types';
import type { SceneFrame, WorldSetup } from '../sim/types';

export type ToWorker =
  | { readonly type: 'start'; readonly options: SessionOptions }
  | {
      readonly type: 'input';
      readonly held: readonly Action[];
      readonly pressed: readonly Action[];
    }
  | { readonly type: 'pause'; readonly paused: boolean }
  | { readonly type: 'pace'; readonly pace: Pace }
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
 * pause an input is answered by idle as well, and everything else as always.
 */
export type FromWorker =
  | { readonly type: 'ready'; readonly setup: WorldSetup; readonly options: SessionOptions }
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
  | {
      readonly type: 'review';
      readonly clips: readonly Clip[];
      /** Everything that changed the scores, so that the page knows them at any time. */
      readonly moments: readonly Moment[];
      /**
       * First and last moment of the recording, in seconds since the start of play. It ends later
       * than the match clock, because the pieces come to rest after the end.
       */
      readonly start: number;
      readonly end: number;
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
