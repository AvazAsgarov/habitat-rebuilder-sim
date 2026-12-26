import type { Tournament } from '../../../modes/tournament';
import type { ModeDefinition } from '../../../modes/types';
import type { BestRun, Marks, Step } from '../../../progress';
import type { SavedResult, Settings } from '../../../progress/types';
import type { RobotDefinition } from '../../../robots/types';

/** What the pages of the home screen show. */
export interface HomeState {
  readonly settings: Settings;
  readonly robot: RobotDefinition;
  readonly mode: ModeDefinition;
  /** Newest first. */
  readonly results: readonly SavedResult[];
  readonly runs: readonly BestRun[];
  readonly path: readonly Step[];
  /** Of the matches that the player has judged. */
  readonly marks: Marks;
  /** The tournament that goes on, or one with other teams that nobody has begun. */
  readonly day: Tournament;
}
