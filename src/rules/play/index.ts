import { carryRule } from './carry';
import { crossRule } from './cross';
import { hitRule } from './hit';
import { looseRule } from './loose';
import { touchRule } from './touch';
import type { PlayRule } from './types';

/** Every penalty during play. A new one is one file plus one line here. */
const PLAY_RULES: readonly (() => PlayRule)[] = [
  crossRule,
  touchRule,
  carryRule,
  looseRule,
  hitRule,
];

/** One set of watchers for one robot, with nothing remembered yet. */
export const watchRobot = (): PlayRule[] => PLAY_RULES.map((create) => create());

export type { PlayRule };
