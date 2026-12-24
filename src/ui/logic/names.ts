import type { BotSkill } from '../../control/bot/types';
import type { AssistLevel, Pace } from '../../control/types';
import type { SavedResult } from '../../progress/types';

export const LEVEL_NAMES: Record<AssistLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const SKILL_NAMES: Record<BotSkill, string> = {
  rookie: 'Rookie',
  regular: 'Regular',
  champion: 'Champion',
};

export const PACE_NAMES: Record<Pace, string> = { calm: 'Calm', normal: 'Normal', full: 'Full' };

/** Compare scores only with this beside them: a fast robot has time for more trees. */
export const speedName = (pace: Pace): string => `${PACE_NAMES[pace].toLowerCase()} speed`;

/** "Easy, calm speed" */
export const conditionsOf = ({ level, pace }: Pick<SavedResult, 'level' | 'pace'>): string =>
  `${LEVEL_NAMES[level]}, ${speedName(pace)}`;

/** Less help makes the same score worth more, so a score is never shown without it. */
export const withHelp = (level: AssistLevel): string => `with ${LEVEL_NAMES[level]} help`;
