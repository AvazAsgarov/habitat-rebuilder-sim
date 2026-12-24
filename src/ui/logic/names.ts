import type { AssistLevel } from '../../control/types';

export const LEVEL_NAMES: Record<AssistLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

/** Less help makes the same score worth more, so a score is never shown without it. */
export const withHelp = (level: AssistLevel): string => `with ${LEVEL_NAMES[level]} help`;
