/** What a take of a film is. */
import type { CameraMode } from '../../../src/progress/types';
import type { Team } from '../../../src/spec/field';
import type { RuleId } from '../../../src/spec/rules';
import type { Shot } from './camera';
import type { Cue, Seen } from './cues';
import type { PageName } from './pages';
import type { Game } from './play';
import type { Presses } from './referee';

/** Pictures in a second of the film. */
export const FPS = 60;
/** Exposures for one picture, if a take does not say otherwise. */
export const USUAL = 16;

export interface Take {
  /**
   * A match, or the robots behind the menu, each until the second in which the next one comes. Or a
   * page of the menu, on which something happens.
   */
  readonly game:
    | Game
    | { readonly show: readonly (readonly [from: number, robot: string])[] }
    | { readonly page: PageName };
  /** The first picture: a time in seconds, negative before the start, or something that happens. */
  readonly from: number | Cue;
  /** Length on the screen, or for a film in real time what happens at its end. */
  readonly seconds: number | Cue;
  /**
   * Seconds of the match in one second of the film, at a moment of the film. `mark` is the moment
   * of the cue.
   */
  readonly speed?: (t: number, mark: Seen) => number;
  /**
   * `mark` is the moment of the cue; `seen` is the robot now. When two friends play, each half asks
   * for its own camera with the robot of its `team`. Or the cameras of the simulator, each with the
   * second in which the player changes to it. Without one it holds its own camera.
   */
  readonly camera:
    | ((t: number, seen: Seen, mark: Seen, team: Team) => Shot)
    | readonly (readonly [from: number, mode: CameraMode])[];
  /**
   * Opens the replay at the first picture and shows the scene in which this rule counted. It runs
   * for two seconds, stops where the referee decided, and stays there. The camera is its own. The
   * strip that opens a replay comes again at the end, so that a loop can begin again under it.
   */
  readonly replay?: RuleId;
  /** Judges the match: what the referee presses, and when. The match has to be one to judge. */
  readonly judge?: Presses;
  /** Shows the menu, the display of the match and the result, as the player sees them. */
  readonly display?: boolean;
  /** The player has never played, so the display says what to do for the first steps of the path. */
  readonly isFirst?: true;
  /** Shows which keys are pressed. */
  readonly keys?: boolean;
  /** Points and penalties at the place where they happen. */
  readonly labels?: boolean;
  /** The ring where the hand comes down. */
  readonly ring?: boolean;
  /** Nothing nearer than this is drawn, in metres. Inside a robot it has to be small. */
  readonly near?: number;
  /** How long the shutter is open, as a share of the time between two pictures. */
  readonly shutter?: number;
  readonly exposures?: number;
  /** Style rules for this film only, for example to hide the key help. */
  readonly css?: string;
}
