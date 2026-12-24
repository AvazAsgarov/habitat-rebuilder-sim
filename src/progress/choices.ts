/** The values each setting may have, used to check what comes out of the storage. */
import type { AssistLevel } from '../control/types';
import type { TreeValue } from '../spec/rules';
import type { CameraMode, PieceLook, Quality } from './types';

export const LEVELS: readonly AssistLevel[] = ['easy', 'medium', 'hard'];
export const TREE_VALUES: readonly TreeValue[] = [140, 90];
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'balanced', 'fast'];
export const PIECE_LOOKS: readonly PieceLook[] = ['white', 'colour'];
export const CAMERAS: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw', 'free'];

export const isOneOf = <T>(choices: readonly T[], value: unknown): value is T =>
  (choices as readonly unknown[]).includes(value);
