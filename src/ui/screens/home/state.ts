import type { ModeDefinition } from '../../../modes/types';
import type { SavedResult, Settings } from '../../../progress/types';
import type { RobotDefinition } from '../../../robots/types';

/** What the pages of the home screen show. */
export interface HomeState {
  readonly settings: Settings;
  readonly robot: RobotDefinition;
  readonly mode: ModeDefinition;
  /** Newest first. */
  readonly results: readonly SavedResult[];
}
