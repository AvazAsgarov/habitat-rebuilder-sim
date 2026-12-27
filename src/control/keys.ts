/** Which key does what: for one player, and on every page around the match. */
import type { Action } from './types';

/** Which key asks for what, by KeyboardEvent.code, so that it works on every keyboard layout. */
export type KeyMap = Readonly<Record<string, Action>>;

/** For one player, who may drive with either hand. */
export const KEYS: KeyMap = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'slow',
  ShiftRight: 'slow',
  Space: 'grip',
  Digit1: 'pose:pickup-block',
  Digit2: 'pose:pickup-cone',
  Digit3: 'pose:carry',
  Digit4: 'pose:place-1',
  Digit5: 'pose:place-2',
  Digit6: 'pose:place-cone',
  KeyE: 'arm-up',
  KeyQ: 'arm-down',
  KeyR: 'tool-up',
  KeyF: 'tool-down',
};

/** Keys for the page around the match. They never reach the robot. */
export const PAGE_KEYS = {
  camera: 'KeyC',
  rescue: 'KeyT',
  penalties: 'KeyL',
  help: 'KeyH',
  pause: 'Escape',
  /** Stops the match and shows the last mistake again. */
  replay: 'KeyV',
  /**
   * Five seconds back, or in a drill to its start. Far from the other keys of one player, because it
   * throws something away. For two it lies right beside a key that places the cone. So there it
   * works only in the pause.
   */
  back: 'Backspace',
  /** Sound off, and on again. It works on every page. */
  sound: 'KeyM',
} as const;

/** Keys of the replay screen, where nobody drives. The keys for camera and pause stay the same. */
export const REPLAY_KEYS = {
  play: 'Space',
  /** The same for whoever sits on the right. */
  playRight: 'Enter',
  again: 'KeyR',
  earlier: 'ArrowLeft',
  later: 'ArrowRight',
  previous: 'ArrowUp',
  next: 'ArrowDown',
} as const;

/** Keys for whoever judges a match. Camera, pause and the spot keys stay the same. */
export const JUDGE_KEYS = {
  /** Stops the match, and lets it go on. */
  whistle: 'Space',
  /** Through a quiet part of the match: on, and off again. */
  faster: 'ArrowRight',
  blue: 'ArrowLeft',
  red: 'ArrowRight',
  again: 'KeyR',
  done: 'Enter',
} as const;

/** The rules to call, in the order in which they stand on the screen. */
export const RULE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'] as const;

/** Held down in a replay, they walk round the spot of a scene, as long as the camera is there. */
export const SPOT_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  higher: 'KeyW',
  lower: 'KeyS',
  back: 'KeyQ',
  nearer: 'KeyE',
} as const;

/** The digit is what the speed is divided by. */
export const SPEED_KEYS = { Digit1: 1, Digit2: 0.5, Digit4: 0.25, Digit8: 0.125 } as const;
export type ReplaySpeed = (typeof SPEED_KEYS)[keyof typeof SPEED_KEYS];
export const REPLAY_SPEEDS: readonly ReplaySpeed[] = Object.values(SPEED_KEYS);
