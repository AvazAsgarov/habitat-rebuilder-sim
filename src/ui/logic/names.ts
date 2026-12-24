import type { AssistLevel, Pace } from '../../control/types';

export const LEVEL_NAMES: Record<AssistLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const PACE_NAMES: Record<Pace, string> = { calm: 'Calm', normal: 'Normal', full: 'Full' };

/** Less help makes the same score worth more, so a score is never shown without it. */
export const withHelp = (level: AssistLevel): string => `with ${LEVEL_NAMES[level]} help`;
