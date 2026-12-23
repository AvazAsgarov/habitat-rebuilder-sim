import type { Action } from './types';

/** Which key asks for what, by KeyboardEvent.code, so that it works on every keyboard layout. */
export const KEYS: Readonly<Record<string, Action>> = {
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
  KeyR: 'wrist-up',
  KeyF: 'wrist-down',
};
