/** One match, until the next one takes its place: who plays it, what for, and how it stands. */
import { keySet, TEAM_AT, type Side } from '../control';
import type { Pace } from '../control/types';
import { allowsCrew, isBot, MODES, nextSituation } from '../modes';
import type { NextMatch } from '../modes/tournament';
import type {
  MatchResult,
  ModeDefinition,
  OpponentOptions,
  SessionOptions,
  SessionStatus,
  SessionUpdate,
} from '../modes/types';
import {
  CAMERAS,
  chooseFor,
  friendOn,
  isForTwo,
  paceOf,
  pathOf,
  proves,
  type CameraMode,
  type FriendSettings,
  type SavedResult,
  type Settings,
  type Skill,
} from '../progress';
import type { Covered, GameView, ViewOptions } from '../render/types';
import type { SoundView } from '../sound';
import type { Team } from '../spec/field';
import type { GameUi, SpeedHelp } from '../ui/types';
import { LastTree } from './last-tree';
import type { Logbook } from './logbook';
import { PathWatch } from './path-watch';
import { People } from './people';
import type { FromWorker } from './protocol';
import { RunToBeat } from './run-to-beat';
import { SpeedWatch } from './speed-watch';
import type { Stage } from './stage';
import { Thrift } from './thrift';
import type { TournamentDesk } from './tournament-desk';

/** What stays when another match begins. */
export interface House {
  readonly ui: GameUi;
  readonly stage: Stage;
  readonly sound: SoundView;
  readonly logbook: Logbook;
  readonly desk: TournamentDesk;
  readonly settings: () => Settings;
  readonly changeSettings: (settings: Settings) => void;
}

export interface Plan {
  readonly mode: ModeDefinition;
  /** The first player's. */
  readonly team: Team;
  /**
   * People have come to watch. They stay away when only bots play: it is a match to learn from, and a
   * scoreboard in the hall would tell a referee the answers.
   */
  readonly crowd?: boolean;
  /** Two people want to share the robot. */
  readonly crew?: boolean;
  /** The step of the path that the match leads to. */
  readonly step?: Skill | null;
  /** The match of the tournament that it is, and who is on the other side. */
  readonly round?: NextMatch | null;
  /** The match decides itself when nobody else has. */
  readonly seed?: number;
}

/** Played until the clock said 0:00. Free practice has no clock, and a drill is no match. */
const wasWhole = ({ modeId, seconds }: SavedResult): boolean =>
  MODES.some(
    ({ id, drill, seconds: whole }) =>
      id === modeId && !drill && whole !== null && seconds >= whole,
  );

const sideOf = (team?: Team): Side => (team === TEAM_AT.right ? 'right' : 'left');

/** Between friends it is the winner's side, else always the player's own. */
function sideToShow(result: MatchResult): Pick<MatchResult, 'team' | 'score'> {
  const { opponent } = result;
  const hasLost = opponent && !isBot(opponent) && opponent.score.total > result.score.total;
  return hasLost ? opponent : result;
}

export class MatchRoom {
  readonly mode: ModeDefinition;
  /** The first player's. */
  readonly team: Team;
  readonly crowd: boolean;
  /** Two people share the robot. */
  readonly isCrew: boolean;
  readonly round: NextMatch | null;
  /** Where the pieces lie. In a drill with situations it decides which one it is. */
  readonly seed: number;
  people: People;
  /** When it is done, the next one follows. */
  step: Skill | null;
  /** The match as it stands. A replay shows its past, and then it has to come back. */
  live: Pick<SessionUpdate, 'scene' | 'status'> | null = null;
  /** Only in a mode that starts in a camera of its own. The saved one stays as it is. */
  private ownCamera: CameraMode | undefined;
  /** The one that the player set out to do. */
  private readonly asked: Skill | null;
  /** The steps that were done before this match. */
  private readonly stepsBefore: readonly string[];
  private readonly pathWatch: PathWatch;
  private readonly runToBeat: RunToBeat;
  private readonly speed = new SpeedWatch();
  /** The help that is on the screen now. */
  private speedLine: SpeedHelp | null = null;
  readonly thrift = new Thrift();
  private readonly lastTree = new LastTree();
  /** Whose tree or robot is beside the result. */
  private shown: Pick<MatchResult, 'team' | 'score'> | null = null;

  constructor(
    private readonly house: House,
    { mode, team, crowd = false, crew = false, step = null, round = null, seed }: Plan,
  ) {
    const { ui, logbook } = house;
    this.mode = mode;
    this.team = team;
    this.crowd = crowd;
    this.isCrew = crew && allowsCrew(mode);
    this.step = this.asked = step;
    this.round = round;
    this.ownCamera = mode.camera;
    this.people = this.peopleHere();
    this.stepsBefore = logbook.known.steps;
    this.pathWatch = new PathWatch(mode, logbook.known, step);
    this.runToBeat = new RunToBeat(ui, () => this.view, logbook);
    this.seed = seed ?? this.nextSeed();
  }

  /** None begins before the view is there. */
  private get view(): GameView {
    return this.house.stage.view!;
  }

  /** The settings with the camera of this mode. */
  get settings(): Settings {
    const settings = this.house.settings();
    return this.ownCamera ? { ...settings, camera: this.ownCamera } : settings;
  }

  get isAgainstFriend(): boolean {
    return this.mode.opponent === 'friend';
  }

  /** Of the people in this match. */
  get teams(): readonly Team[] {
    return this.isAgainstFriend ? [TEAM_AT.left, TEAM_AT.right] : [this.team];
  }

  /** What this player has chosen for the match. Two friends have other choices than one alone. */
  choiceOf(team?: Team, settings = this.settings): FriendSettings {
    return this.isAgainstFriend ? friendOn(settings, sideOf(team)) : settings;
  }

  /** In a drill with situations the seed decides which one it is. `after` was played just now. */
  nextSeed(after?: number): number {
    const { id: modeId, drill } = this.mode;
    const { settings } = this;
    const played = { modeId, robotId: settings.robotId, pace: paceOf(settings) };
    const { runs } = this.house.logbook.known;
    const known = drill?.situations && nextSituation(drill.situations, runs, played, after);
    return known ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
  }

  /** What the worker has to know. A tournament keeps the value of a tree to its end. */
  options(treeValue: SessionOptions['treeValue']): SessionOptions {
    const { breakdowns } = this.settings;
    const { robotId, level, pace, facing } = this.choiceOf();
    return {
      modeId: this.mode.id,
      robotId,
      level,
      pace: paceOf({ level, pace }),
      treeValue,
      breakdowns,
      team: this.team,
      facing,
      seed: this.seed,
      opponent: this.opponent(),
      crew: this.isCrew,
    };
  }

  private opponent(): OpponentOptions {
    const { robotId, botRobot, botSkill, friend } = this.settings;
    if (this.round) {
      const { rival } = this.round;
      return { robotId: rival.robotId, skill: rival.skill };
    }
    return this.isAgainstFriend
      ? {
          robotId: friend.robotId,
          level: friend.level,
          pace: paceOf(friend),
          facing: friend.facing,
        }
      : { robotId: botRobot === 'same' ? robotId : botRobot, skill: botSkill };
  }

  /** One picture for each player, but only one behind the menu. */
  viewOptions(isHome: boolean): ViewOptions {
    const { crowd } = this;
    const { quality, pieceLook } = this.settings;
    const picture = ({ camera, level }: FriendSettings) => ({ camera, aimGuide: level !== 'hard' });
    if (!this.isAgainstFriend || isHome) {
      return { quality, pieceLook, crowd, ...picture(this.settings) };
    }
    const friend = picture(this.choiceOf(TEAM_AT.right));
    return { quality, pieceLook, crowd, ...picture(this.choiceOf()), friend };
  }

  private peopleHere(): People {
    const { keySet: id, driver } = this.house.settings();
    const set = keySet(id);
    if (this.isAgainstFriend) return People.friends(set);
    return this.isCrew ? People.crew(set, driver, this.team) : People.alone(this.team);
  }

  /** They have chosen other keys, or swapped their jobs. */
  changeKeys(): void {
    this.people = this.peopleHere();
  }

  changePace(pace: Pace): void {
    this.runToBeat.changePace(pace);
  }

  chooseCamera(camera: CameraMode, team?: Team): void {
    this.view.letGo(team);
    this.setCamera(camera, team);
  }

  /** The first press only brings back the camera that the player left by hand. */
  nextCamera(team?: Team): void {
    if (this.view.letGo(team)) return;
    const { camera } = this.choiceOf(team);
    this.setCamera(CAMERAS[(CAMERAS.indexOf(camera) + 1) % CAMERAS.length]!, team);
    this.house.ui.updateSettings(this.settings);
  }

  private setCamera(camera: CameraMode, team?: Team): void {
    const { stage, changeSettings } = this.house;
    const settings = this.house.settings();
    if (this.isAgainstFriend) {
      return changeSettings({ ...settings, ...chooseFor(settings, sideOf(team), { camera }) });
    }
    if (!this.ownCamera) return changeSettings({ ...settings, camera });
    this.ownCamera = camera;
    stage.refresh();
  }

  /** The pause menu knows the camera of this mode, and it may not become the saved one. */
  withSavedCamera(changed: Settings): Settings {
    return this.ownCamera ? { ...changed, camera: this.house.settings().camera } : changed;
  }

  /** The player goes home, and the menu shows the saved one. */
  forgetCamera(): void {
    this.ownCamera = undefined;
  }

  /**
   * Until the player chooses, the keys are shown up to the end of the first whole match. Two people
   * have other keys than one, so for them it is the first one that two have played.
   */
  get showsKeys(): boolean {
    const { keyBar } = this.settings;
    if (keyBar !== 'auto') return keyBar === 'shown';
    const isLikeThis = (result: SavedResult): boolean =>
      isForTwo(result) === this.people.areTwo && wasWhole(result);
    return !this.house.logbook.known.results.some(isLikeThis);
  }

  /** The display, the clock and the keys come with the picture, so that nobody drives blind. */
  begin({ setup, options, first }: Extract<FromWorker, { type: 'ready' }>): void {
    const { ui } = this.house;
    ui.showMatch(this.mode, this.settings, this.step, this.isCrew, this.round);
    this.runToBeat.start(this.mode, options, setup);
    ui.showKeys(this.showsKeys);
    ui.showSpeedHelp(null);
    // The next status comes only after one more picture, and a slow computer needs long for that.
    this.showStatus(first.status);
  }

  private showStatus(status: SessionStatus): void {
    const isFriendFree = this.isAgainstFriend && this.view.isFree(TEAM_AT.right);
    this.house.ui.updateMatch(status, this.view.isFree(), isFriendFree);
  }

  /** The clock stands still in a pause, but what was on its way before still comes. */
  receive({ update, isSlow }: Extract<FromWorker, { type: 'update' }>, isPaused: boolean): void {
    const { ui, sound } = this.house;
    const { status, scene, events, moments } = update;
    if (this.live && status.rewinds > this.live.status.rewinds) {
      ui.forgetAfter(status.elapsed);
      this.view.forget();
      this.lastTree.forgetAfter(status.elapsed);
    }
    this.live = { scene, status };
    this.view.push(scene, status, performance.now());
    const { drill } = this.mode;
    // In most drills nobody counts points. A penalty still matters.
    const isAboutPoints = !drill || drill.situations;
    const worthy = isAboutPoints ? moments : moments.filter(({ kind }) => kind === 'penalty');
    this.view.celebrate(worthy);
    sound.push(scene, status, performance.now());
    sound.celebrate(worthy);
    this.lastTree.watch(moments);
    this.showStatus(status);
    this.checkPath(status);
    this.runToBeat.watch(status, scene);
    if (!isPaused) this.thrift.hear(isSlow, performance.now());
    ui.showSpeedHelp(isPaused ? null : this.speedHelp(status, isSlow));
    if (events.length > 0) ui.addEvents(events);
    if (moments.length > 0) ui.addMoments(moments);
  }

  private speedHelp({ remaining }: SessionStatus, isLate: boolean): SpeedHelp | null {
    const { fps, quality } = this.view.stats();
    // A match that runs late is slow as well, however quick the picture is.
    const rate = isLate ? 0 : fps;
    if (!this.speed.update(rate, remaining, performance.now())) return (this.speedLine = null);
    const fromNow = (): SpeedHelp => {
      if (this.house.stage.withoutCard) return 'no-card';
      if (this.thrift.isOn) return isLate ? 'slow-motion' : 'fewer-pictures';
      return quality === 'fast' ? 'slow-at-lowest' : 'slow';
    };
    // A match is late one moment and on time the next. Nobody can read a line that changes like that.
    return (this.speedLine ??= fromNow());
  }

  /** Kept at this moment: a step that is done stays done, whatever happens in the rest of the match. */
  private checkPath(status: SessionStatus): void {
    if (this.people.areTwo) return;
    const { ui, logbook } = this.house;
    const reached = this.pathWatch.see(status);
    for (const { id } of reached) logbook.reach(id);
    if (!this.step || !reached.includes(this.step)) return;
    // The match goes on, and so does the path, as far as this match can take it.
    this.step = this.pathWatch.next(logbook.known);
    ui.showStepReached(this.step);
  }

  /** It is over. The result goes into the books and onto the screen. */
  conclude(result: MatchResult): void {
    const { ui, logbook, desk } = this.house;
    const before = { ...logbook.known, steps: this.stepsBefore };
    const { result: kept, ...entry } = logbook.add(result, this.mode);
    const tournament = this.round && { round: this.round, counts: desk.add(result) };
    // Nobody can see that in one match, and the path is about one person.
    if (tournament?.counts && !this.isCrew && desk.isOver) logbook.reach('tournament');
    // Played once more, it is a match like any other.
    if (this.step && proves(kept, this.step)) this.step = null;
    this.shown = sideToShow(result);
    const now = logbook.known;
    // Nobody has failed a step that came along on the way.
    const step = pathOf(now).find(({ skill }) => skill === this.asked);
    ui.showResult(result, {
      ...entry,
      before,
      now,
      step: step && !step.isDone ? step : null,
      tournament,
      settings: this.house.settings(),
    });
  }

  /** The camera goes round whatever is beside the result. */
  goRound(covered: Covered): void {
    if (this.shown) this.view.goRound(this.lastTree.of(this.shown), covered, this.shown.team);
  }
}
