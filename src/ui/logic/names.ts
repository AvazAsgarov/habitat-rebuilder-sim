/** What the choices of a player are called on the screen. */
import type { BotSkill } from '../../control/bot/types';
import type { AssistLevel, Pace } from '../../control/types';
import type { CameraMode, SavedResult } from '../../progress/types';
import type { Facing } from '../../spec/field';
import { formatCount } from './format';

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

/** A bot by its level, or the friend on the right of the keyboard. */
export const opponentName = ({ skill }: { readonly skill?: BotSkill }): string =>
  skill ? SKILL_NAMES[skill] : 'Friend';

export const PACE_NAMES: Record<Pace, string> = { calm: 'Calm', normal: 'Normal', full: 'Full' };

export const FACING_NAMES: Record<Facing, string> = {
  containers: 'Containers',
  nursery: 'Nursery',
};

export const CAMERA_NAMES: Record<CameraMode, string> = {
  driver: 'Driver',
  chase: 'Behind',
  top: 'Above',
  claw: 'Claw',
};

/** Compare scores only with this beside them: a fast robot has time for more trees. */
export const speedName = (pace: Pace): string => `${PACE_NAMES[pace].toLowerCase()} speed`;

/** "Easy, calm speed", or "Easy, calm speed, with 2 rewinds" */
export const conditionsOf = ({
  level,
  pace,
  rewinds,
}: Pick<SavedResult, 'level' | 'pace' | 'rewinds'>): string =>
  [LEVEL_NAMES[level], speedName(pace), rewinds ? `with ${formatCount(rewinds, 'rewind')}` : '']
    .filter(Boolean)
    .join(', ');

/** Less help makes the same score worth more, so a score is never shown without it. */
export const withHelp = (level: AssistLevel): string => `with ${LEVEL_NAMES[level]} help`;
