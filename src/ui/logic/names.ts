import type { AssistLevel, Pace } from '../../control/types';

export const LEVEL_NAMES: Record<AssistLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const PACE_NAMES: Record<Pace, string> = { calm: 'Calm', normal: 'Normal', full: 'Full' };

/** Compare scores only with this beside them: a fast robot has time for more trees. */
export const speedName = (pace: Pace): string => `${PACE_NAMES[pace].toLowerCase()} speed`;

/** Added wherever the conditions of a match are listed. */
export const withBreakdowns = (breakdowns: boolean | undefined): string =>
  breakdowns ? ', breakdowns' : '';

/** Less help makes the same score worth more, so a score is never shown without it. */
export const withHelp = (level: AssistLevel): string => `with ${LEVEL_NAMES[level]} help`;
