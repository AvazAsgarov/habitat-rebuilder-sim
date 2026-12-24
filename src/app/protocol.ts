/** Messages between the page and the physics worker. */
import type { Action, Pace } from '../control/types';
import type { SessionOptions, SessionUpdate } from '../modes/types';
import type { WorldSetup } from '../sim/types';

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
  | { readonly type: 'stop' };

/** Every input is answered by exactly one update or idle. */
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
  | { readonly type: 'idle' }
  | { readonly type: 'error'; readonly message: string };
