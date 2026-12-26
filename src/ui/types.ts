import type { ReplaySpeed } from '../control';
import type { Clip, Span } from '../modes/clips';
import type { NextMatch, Tournament } from '../modes/tournament';
import type { MatchResult, ModeDefinition, Moment, SessionStatus } from '../modes/types';
import type { BestRun } from '../progress/best-runs';
import type { Evidence, Skill, Step } from '../progress/path';
import type { CameraMode, SavedResult, Settings } from '../progress/types';
import type { Covered, Edges, ReplayCamera } from '../render/types';
import type { RobotMeasurement } from '../robots/measured';
import type { RobotDefinition } from '../robots/types';
import type { RuleEvent } from '../rules/types';
import type { Team } from '../spec/field';

export interface UiData {
  readonly modes: readonly ModeDefinition[];
  readonly robots: readonly RobotDefinition[];
  /** Results of the automatic driver; robots may be missing. */
  readonly measured: readonly RobotMeasurement[];
  readonly version: string;
}

/** What the player asks for by clicking. */
export interface UiActions {
  /**
   * `stepId`: the step of the learning path that this match is for. It is always for one person.
   * `crew`: two people share the robot, where `allowsCrew`. A tournament has a page before its matches.
   */
  start(modeId: string, stepId?: string, crew?: boolean): void;
  /** The next match of the tournament. `crew` counts for the first one, and for the others with it. */
  playTournament(crew?: boolean): void;
  /** Ends it. Another one waits, with other teams. */
  renewTournament(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  /** End now and count the score. */
  finish(): void;
  /** Leave to the home screen without a result, or to the page of the tournament. */
  quit(): void;
  /** Five seconds back, where the mode allows it: `SessionStatus.canRewind`. */
  rewind(): void;
  /** The last mistake again: from the match, its pause or its result. With a team: a mistake of theirs. */
  openReplay(team?: Team): void;
  /** Back to the pause of the match, or to the result. */
  closeReplay(): void;
  readonly replay: ReplayActions;
  changeSettings(settings: Settings): void;
  /**
   * Also the camera that was chosen before, for a player who looks around by hand. Without a team it
   * is for the first player, here and below.
   */
  chooseCamera(camera: CameraMode, team?: Team): void;
  nextCamera(team?: Team): void;
  /** Everything that is known about the player. */
  clearResults(): void;
  /** The home screen hides another part of the picture than before, or shows a guest there. */
  cover(covered: Covered, guest?: ShownRobot | null): void;
  /** The match display hides this much at each edge of the picture, or of the half of this team. */
  coverMatch(edges: Edges, team?: Team): void;
  /** The same for the replay, as long as it is open. */
  coverReplay(edges: Edges): void;
  /** The result hides this part of the picture. The camera shows the last tree beside it. */
  coverResult(covered: Covered): void;
}

/** A robot in the picture of the home screen that is not the chosen one. */
export interface ShownRobot {
  readonly robotId: string;
  /** It is the next opponent and stands on the other half of the field. */
  readonly isRival: boolean;
}

/** What the player asks for while a replay is open. */
export interface ReplayActions {
  /** Plays up to the decision of this scene and stops there. */
  show(clip: Clip): void;
  /** Plays or stops. */
  toggle(): void;
  /** The scene from its beginning, or the last two seconds. */
  again(): void;
  /** One picture on or back. */
  step(direction: 1 | -1): void;
  seek(time: number): void;
  setSpeed(speed: ReplaySpeed): void;
  /** Only the scenes of this team, or null for those of both. */
  only(team: Team | null): void;
}

/** What can be watched again. */
export interface ReplayData extends Span {
  readonly clips: readonly Clip[];
  /** Everything that changed the scores. */
  readonly moments: readonly Moment[];
  /** The player's. Between two friends the first one's. */
  readonly team: Team;
  /** Length of the match, null without a clock. */
  readonly seconds: number | null;
  readonly isDuel: boolean;
  /** The other team is a friend and no bot. */
  readonly isFriends: boolean;
  readonly isDrill: boolean;
}

/** Where a replay stands. */
export interface ReplayState {
  /** Seconds on the clock of the recording. */
  readonly time: number;
  readonly clip: Clip | null;
  readonly isPlaying: boolean;
  readonly speed: ReplaySpeed;
  readonly camera: ReplayCamera;
  /** The list holds only the scenes of this team, or all of them. */
  readonly only: Team | null;
}

/** What the result screen needs besides the match itself. */
export interface AboutResult {
  /** The best score before this match. */
  readonly best: SavedResult | null;
  /** After a drill: the best run before this one. */
  readonly bestRun: BestRun | null;
  /** What was known about the player before this result, and with it. The path follows from it. */
  readonly before: Evidence;
  readonly now: Evidence;
  /** The step of the path that this match was played for, if it is still open now. */
  readonly step: Step | null;
  /**
   * Only for a match of the tournament. It does not count when the same match was played in another
   * tab, or the tournament was deleted there.
   */
  readonly tournament: { readonly round: NextMatch; readonly counts: boolean } | null;
  /** False when the browser did not keep the result. */
  readonly saved: boolean;
  readonly settings: Settings;
}

/** Why the picture or the match is slow, as far as the page can tell. */
export type SpeedHelp = 'no-card' | 'slow' | 'slow-at-lowest';

/** Menus and match display as plain HTML over the canvas. */
export interface GameUi {
  showHome(settings: Settings, known: Evidence, day: Tournament): void;
  /** Its page, over the home screen. */
  openTournament(): void;
  showLoading(): void;
  /**
   * `step`: what the player has set out to do. The display says how, until it is reached. `isCrew`:
   * two people share the robot. `round`: which match of a tournament it is, and against whom.
   */
  showMatch(
    mode: ModeDefinition,
    settings: Settings,
    step?: Skill | null,
    isCrew?: boolean,
    round?: NextMatch | null,
  ): void;
  /** The step is reached, and it stays done whatever happens now. `next` can follow in this match. */
  showStepReached(next: Skill | null): void;
  /** In a drill: the best run so far with this robot at this speed. */
  showBestRun(best: BestRun | null): void;
  /** In a drill: seconds behind the best run, negative for ahead, null while that is not known. */
  showGap(gap: number | null): void;
  /**
   * `isFree`: the player looks around by hand instead of through the chosen camera. `isFriendFree`:
   * the same for the friend on the right.
   */
  updateMatch(status: SessionStatus, isFree: boolean, isFriendFree?: boolean): void;
  /** During a match: all keys in one line, or only the one that shows them. */
  showKeys(shown: boolean): void;
  /** Shows or hides the list of penalties. */
  toggleLog(): void;
  /** Settings changed by a key during a match or a pause, such as the camera with C. */
  updateSettings(settings: Settings): void;
  /** Penalties of both teams: a card with rule, reason and points, and a line in the list. */
  addEvents(events: readonly RuleEvent[]): void;
  /** What else happened, such as a new leader. Call it after `updateMatch` with the new scores. */
  addMoments(moments: readonly Moment[]): void;
  showPause(settings: Settings, isFree: boolean): void;
  hidePause(): void;
  openReplay(data: ReplayData): void;
  /** Call it with every picture of a replay. */
  drawReplay(state: ReplayState): void;
  /** The player went back: what the display says about the lost seconds goes away. */
  forgetAfter(time: number): void;
  showResult(result: MatchResult, about: AboutResult): void;
  /** The same result again, after its replay. */
  returnToResult(): void;
  /** What has failed: the physics in the middle of a match, or the 3D view at the start. */
  showError(what: 'physics' | 'view'): void;
  /** One line on the home screen and during a match, or none. Nothing else speaks of slowness. */
  showSpeedHelp(help: SpeedHelp | null): void;
}
