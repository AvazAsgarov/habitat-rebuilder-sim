/** The values each setting may have, used to check what comes out of the storage. */
import type { AssistLevel, Pace } from '../control/types';
import type { TreeValue } from '../spec/rules';
import type {
  CameraMode,
  KeyBar,
  PieceLook,
  Quality,
  Settings,
  Stars,
  TextSize,
  Volume,
} from './types';

export const LEVELS: readonly AssistLevel[] = ['easy', 'medium', 'hard'];
/** From slow to fast. */
export const PACES: readonly Pace[] = ['calm', 'normal', 'full'];
export const isFaster = (pace: Pace, than: Pace): boolean =>
  PACES.indexOf(pace) > PACES.indexOf(than);
const PACE_OF_LEVEL: Record<AssistLevel, Pace> = { easy: 'calm', medium: 'normal', hard: 'normal' };
/** Beginners start gently: the speed follows the level, until the player chooses one. Then it stays. */
export const paceOf = ({ level, pace }: Pick<Settings, 'level' | 'pace'>): Pace =>
  pace ?? PACE_OF_LEVEL[level];
export const TREE_VALUES: readonly TreeValue[] = [140, 90];
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'balanced', 'fast'];
export const PIECE_LOOKS: readonly PieceLook[] = ['white', 'colour'];
export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'largest'];
export const CAMERAS: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];
export const KEY_BARS: readonly KeyBar[] = ['auto', 'shown', 'hidden'];
export const VOLUMES: readonly Volume[] = [0, 1, 2, 3];

export const STARS: readonly Stars[] = [0, 1, 2, 3];

export const isOneOf = <T>(choices: readonly T[], value: unknown): value is T =>
  (choices as readonly unknown[]).includes(value);
