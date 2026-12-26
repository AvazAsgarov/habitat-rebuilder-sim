import type { ReplaySpeed } from '../control';
import type { Moment, SessionStatus } from '../modes/types';
import type { Volume } from '../progress/types';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';

export interface Listeners {
  /** Whose robots people drive here. Two of them sit side by side, the first one on the left. */
  readonly players: readonly Team[];
  /** Spectators sit in the hall. Only in a tournament. */
  readonly crowd?: boolean;
}

/**
 * What can be heard of a match. It is told the same things as the picture and works out by itself
 * what they sound like. It makes no sound before the first click or key, none while the window is
 * not in front, and it never fails: on a computer without sound everything stays silent.
 */
export interface SoundView {
  /** Another match. Nothing of the one before can be heard any more. Then nothing is paused. */
  load(setup: WorldSetup, listeners: Listeners): void;
  /** Every new picture of a match. When none comes any more, the robots fall silent. */
  push(scene: SceneFrame, status: SessionStatus, atMs: number): void;
  /** Points, penalties and a new leader. Give it the moments of every update. */
  celebrate(moments: readonly Moment[]): void;
  /**
   * One picture of a replay, for a time in seconds on the clock of the recording. Slow motion sounds
   * lower, like a tape that runs slowly. Pause it while the picture stands still.
   */
  show(scene: SceneFrame, status: SessionStatus, time: number, speed: ReplaySpeed): void;
  /** Silence at once, or on with it. Tell it as often as you like. */
  pause(paused: boolean): void;
  /** The player hears a note at the new loudness. 0 is off. */
  setVolume(volume: Volume): void;
  dispose(): void;
}
