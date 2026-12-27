/**
 * Looks up robots and modes by their id. An id may come from another version of the simulator, which
 * knew other ones, so every lookup has an answer for an unknown one.
 */
import type { ModeDefinition } from '../../modes/types';
import type { RobotDefinition } from '../../robots/types';
import type { UiData } from '../types';

/** To go on with. For an unknown id it is the first one. */
export const robotOf = ({ robots }: Pick<UiData, 'robots'>, robotId: string): RobotDefinition =>
  robots.find(({ id }) => id === robotId) ?? robots[0]!;

/** To go on with. For an unknown id it is the first one. */
export const modeOf = ({ modes }: Pick<UiData, 'modes'>, modeId: string): ModeDefinition =>
  modes.find(({ id }) => id === modeId) ?? modes[0]!;

/** For what was played already: there the first robot would be a lie. */
export const robotName = ({ robots }: Pick<UiData, 'robots'>, robotId: string): string =>
  robots.find(({ id }) => id === robotId)?.name ?? 'Retired robot';

/** For what was played already. */
export const modeTitle = ({ modes }: Pick<UiData, 'modes'>, modeId: string): string =>
  modes.find(({ id }) => id === modeId)?.title ?? modeId;
