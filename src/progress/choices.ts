/** The values each setting may have, used to check what comes out of the storage. */
import type { AssistLevel, Pace } from '../control/types';
import type { TreeValue } from '../spec/rules';
import type { CameraMode, KeyBar, PieceLook, Quality } from './types';

export const LEVELS: readonly AssistLevel[] = ['easy', 'medium', 'hard'];
export const PACES: readonly Pace[] = ['calm', 'normal', 'full'];
/** Beginners start gently. After that everybody chooses freely. */
export const PACE_OF_LEVEL: Record<AssistLevel, Pace> = {
  easy: 'calm',
  medium: 'normal',
  hard: 'normal',
};
export const TREE_VALUES: readonly TreeValue[] = [140, 90];
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'balanced', 'fast'];
export const PIECE_LOOKS: readonly PieceLook[] = ['white', 'colour'];
export const CAMERAS: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];
export const KEY_BARS: readonly KeyBar[] = ['auto', 'shown', 'hidden'];

export const isOneOf = <T>(choices: readonly T[], value: unknown): value is T =>
  (choices as readonly unknown[]).includes(value);
