/** Connects the picture, the menus, the keyboard and the physics worker. */
import { keySet, PAGE_KEYS, REPLAY_KEYS, TEAM_AT, type Side } from '../control';
import type { Pace } from '../control/types';
import { allowsCrew, isBot, MODES, getMode, nextSituation } from '../modes';
import { MATCHES } from '../modes/judging';
import { modeOf } from '../modes/lab';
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
  SKILLS,
  chooseFor,
  friendOn,
  isForTwo,
  loadSettings,
  nextToJudge,
  paceOf,
  pathOf,
  proves,
  saveSettings,
  type CameraMode,
  type FriendSettings,
  type SavedResult,
  type Settings,
  type Skill,
} from '../progress';
import type { Covered, Edges, GameView, ViewOptions } from '../render/types';
import { ROBOTS } from '../robots';
import { MEASURED } from '../robots/measured';
import type { WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import { createGameUi } from '../ui';
import type { GameUi, SpeedHelp, UiActions } from '../ui/types';
import { drawsWithoutCard } from './graphics-card';
import { JudgeRoom } from './judge-room';
import { Laboratory, type LabReview } from './laboratory';
import { LastTree } from './last-tree';
import { Logbook } from './logbook';
import { PathWatch } from './path-watch';
import { People } from './people';
import { followPointer } from './pointer';
import type { FromWorker, ToWorker } from './protocol';
import { ReplayRoom } from './replay-room';
import { RunToBeat } from './run-to-beat';
import { SpeedWatch } from './speed-watch';

/** What is about to open, once the view has drawn its first picture. */
interface Coming {
  readonly setup: WorldSetup;
  /** Puts the pieces, the robots and the camera at their places. */
  readonly arrange: () => void;
  readonly begin: () => void;
}
type Ready = Extract<FromWorker, { type: 'ready' }>;
type Screen = 'home' | 'loading' | 'match' | 'paused' | 'replay' | 'result' | 'judging' | 'error';

/** Long enough for the menu to draw what was chosen. */
const ANSWER_MS = 60;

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

export class Game implements UiActions {
  readonly replay: ReplayRoom;
  readonly lab: Laboratory;
  readonly judge: JudgeRoom;
  /** The first player's. */
  private team: Team = 'blue';
  private people = People.alone(this.team);
  private readonly worker: Worker;
  /** The 3D view. The menu does not wait for it, so at first there is none. */
  private loaded: GameView | null = null;
  /** The first picture of what it built last is on the screen, so it can go on drawing. */
  private isDrawn = false;
  private readonly ui: GameUi;
  private settings: Settings = loadSettings();
  /** Only while a mode is played that starts in a camera of its own. The saved one stays as it is. */
  private ownCamera: CameraMode | undefined;
  private readonly logbook = new Logbook(() => this.refreshHome());
  private readonly runToBeat: RunToBeat;
  private screen: Screen = 'home';
  private mode: ModeDefinition = MODES[0]!;
  /** Of the match that was started last. */
  private seed = 0;
  /** Two people share the robot in this match. */
  private isCrew = false;
  /** The step of the path that the match leads to now: when one is done, the next one follows. */
  private step: Skill | null = null;
  /** The one that the player set out to do. */
  private asked: Skill | null = null;
  private readonly pathWatch = new PathWatch();
  /** The steps that were done before this match. */
  private stepsBefore: readonly string[] = [];
  /** The match as it stands. A replay shows its past, and then it has to come back. */
  private live: Pick<SessionUpdate, 'scene' | 'status'> | null = null;
  private replayFrom: 'paused' | 'result' | 'lab' = 'paused';
  /** Whose mistake the replay begins with. */
  private mistakeOf: Team | null = null;
  /** It is ready to begin, but its picture is not there yet. */
  private next: Coming | null = null;
  /** The worker still works on the last input. */
  private waiting = false;
  private robotTimer = 0;
  /** Ends a drag of the picture. */
  private readonly dropPicture: () => void;
  /** What the menu hides of the picture. */
  private covered: Covered | undefined;
  /** What the match display hides of it. */
  private readonly matchEdges = new Map<Team, Edges>();
  private readonly speed = new SpeedWatch();
  private readonly lastTree = new LastTree();
  /** Whose tree or robot is beside the result. */
  private shown: Pick<MatchResult, 'team' | 'score'> | null = null;
  private withoutCard = false;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, version: string) {
    const data = { modes: MODES, robots: ROBOTS, measured: MEASURED, version };
    this.ui = createGameUi(root, data, this);
    const view = (): GameView => this.view;
    this.runToBeat = new RunToBeat(this.ui, view, this.logbook);
    this.replay = new ReplayRoom(this.ui, view, (message) => {
      if (this.replayFrom === 'lab' && message.type === 'look') this.lab.look(message.time);
      else this.send(message);
    });
    this.lab = new Laboratory({
      show: (known) => this.ui.showLab(known),
      open: (review) => this.showLabMatch(review),
      see: (scene) => this.replay.receive(scene),
    });
    this.judge = new JudgeRoom(this.ui, view, (message) => this.send(message), this.logbook);
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
    this.worker.onerror = (event) => this.fail(event.message);

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.keyUp(event));
    window.addEventListener('blur', () => {
      this.pause();
      this.replay.letGo();
    });
    // Ctrl is beside the keys for driving, and Ctrl and W close the page at once.
    window.addEventListener('beforeunload', (event) => {
      if (this.screen === 'match' && this.mode.seconds !== null) event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    // Escape may only give the screen back, without telling the page. The player meant a break.
    document.addEventListener('fullscreenchange', () => document.fullscreenElement ?? this.pause());

    this.dropPicture = followPointer(canvas, {
      turn: (right, down, from) =>
        this.canLookAround() && this.view.turn(right, down, this.view.playerAt(from)),
      zoom: (factor, x, y) => this.canLookAround() && this.view.zoom(factor, x, y),
      letGo: (at) => this.loaded?.letGo(this.view.playerAt(at)),
    });

    this.goHome();
    requestAnimationFrame(this.draw);
    this.loadView(canvas).catch((error: unknown) => this.fail(String(error), 'view'));
  }

  /** Two thirds of the code are the 3D view, and it takes a moment to build. The menu comes first. */
  private async loadView(canvas: HTMLCanvasElement): Promise<void> {
    const { createGameView } = await import('../render');
    const { robotId, side } = this.settings;
    const view = await createGameView(canvas, this.viewOptions(), robotId, side);
    this.loaded = view;
    // Meanwhile the player may have changed the settings, or started a match for two.
    view.setOptions(this.viewOptions());
    this.withoutCard = drawsWithoutCard(canvas);
    this.resize();
    if (this.screen === 'home') this.showField();
    await view.firstPicture();
    this.isDrawn = true;
    canvas.classList.add('is-drawn');
    if (this.next) this.prepare(this.next);
  }

  /** For all that happens in a match: none begins before the view is there. */
  private get view(): GameView {
    return this.loaded!;
  }

  private resize(): void {
    this.loaded?.resize(window.innerWidth, window.innerHeight);
  }

  start(modeId: string, stepId?: string, crew = false, seed?: number): void {
    const { treeValue, breakdowns, botSkill, side } = this.settings;
    this.mode = getMode(modeId);
    // A match needs the whole computer, also one that bots play.
    this.lab.stop();
    if (this.mode.isJudged) return this.startJudged(this.nextToJudge);
    this.judge.forget();
    this.team = this.isAgainstFriend ? TEAM_AT.left : side;
    const { robotId, level, pace, facing } = this.choiceOf();
    this.ownCamera = this.mode.camera;
    this.screen = 'loading';
    this.next = null;
    this.loaded?.setOptions(this.viewOptions());
    // Against another bot than the one of the step, it is a match like any other.
    this.step =
      SKILLS.find(({ id, bot }) => id === stepId && (bot ?? botSkill) === botSkill) ?? null;
    this.asked = this.step;
    this.stepsBefore = this.logbook.known.steps;
    // The path is about one person.
    this.isCrew = crew && !this.step && allowsCrew(this.mode);
    this.people = this.peopleHere();
    this.pathWatch.start(this.mode, this.logbook.known, this.step);
    this.ui.showLoading();
    const options: SessionOptions = {
      modeId,
      robotId,
      level,
      pace: paceOf({ level, pace }),
      treeValue,
      breakdowns,
      team: this.team,
      facing,
      seed: (this.seed = seed ?? this.nextSeed()),
      opponent: this.opponent(),
      crew: this.isCrew,
    };
    this.send({ type: 'start', options });
  }

  playSituation(seed = this.nextSeed(this.seed)): void {
    this.start(this.mode.id, this.step?.id, false, seed);
  }

  /** In a drill with situations the seed decides which one it is. `after` was played just now. */
  private nextSeed(after?: number): number {
    const { id: modeId, drill } = this.mode;
    const played = { modeId, robotId: this.settings.robotId, pace: paceOf(this.settings) };
    const known =
      drill?.situations && nextSituation(drill.situations, this.logbook.known.runs, played, after);
    return known ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
  }

  /** Bots drive both robots, so there is nothing to choose but the number of the match. */
  private startJudged(number: number): void {
    this.screen = 'loading';
    this.step = null;
    this.isCrew = false;
    this.team = TEAM_AT.left;
    this.people = People.alone(this.team);
    this.next = null;
    this.loaded?.setOptions(this.viewOptions());
    this.ui.showLoading();
    this.judge.prepare(number);
    const { field } = this.judge;
    if (field) this.openMatch(field);
  }

  /** While somebody still reads the menu, the computer can play the match that is chosen there. */
  private playAhead(): void {
    const chosen = MODES.find(({ id }) => id === this.settings.modeId);
    this.judge.prepare(chosen?.isJudged ? this.nextToJudge : null);
  }

  private get nextToJudge(): number {
    return nextToJudge(this.logbook.judged, MATCHES.length);
  }

  private opponent(): OpponentOptions {
    const { robotId, botRobot, botSkill, friend } = this.settings;
    return this.isAgainstFriend
      ? {
          robotId: friend.robotId,
          level: friend.level,
          pace: paceOf(friend),
          facing: friend.facing,
        }
      : { robotId: botRobot === 'same' ? robotId : botRobot, skill: botSkill };
  }

  private get isAgainstFriend(): boolean {
    return this.mode.opponent === 'friend';
  }

  /** Of the people in this match. */
  private get teams(): readonly Team[] {
    return this.isAgainstFriend ? [TEAM_AT.left, TEAM_AT.right] : [this.team];
  }

  private peopleHere(): People {
    const set = keySet(this.settings.keySet);
    if (this.isAgainstFriend) return People.friends(set);
    return this.isCrew
      ? People.crew(set, this.settings.driver, this.team)
      : People.alone(this.team);
  }

  pause(): void {
    this.people.clear();
    if (this.screen === 'judging') this.judge.setPaused(true);
    if (this.screen !== 'match') return;
    this.stop();
    this.ui.showPause(this.settingsHere, this.view.isFree());
  }

  private stop(): void {
    this.screen = 'paused';
    this.dropPicture();
    this.send({ type: 'pause', paused: true });
    this.view.pause(true);
  }

  resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'match';
    this.people.clear();
    this.ui.hidePause();
    this.send({ type: 'pause', paused: false });
    this.view.pause(false);
  }

  restart(): void {
    if (this.mode.isJudged) return this.startJudged(this.judge.current);
    // The same situation again. Everywhere else the pieces lie in new places.
    const seed = this.mode.drill?.situations && this.seed;
    this.start(this.mode.id, this.step?.id, this.isCrew, seed);
  }

  finish(): void {
    this.resume();
    if (this.screen === 'match') this.send({ type: 'finish' });
  }

  quit(): void {
    // A match to judge stays there: perhaps somebody comes back to it.
    if (this.mode.isJudged) this.judge.close();
    else this.send({ type: 'stop' });
    this.goHome();
  }

  rewind(): void {
    const isPlaying = this.screen === 'match' || this.screen === 'paused';
    if (isPlaying && this.live?.status.canRewind) this.send({ type: 'rewind' });
  }

  /** It opens when the worker has answered. */
  openReplay(team?: Team): void {
    if (this.screen !== 'match' && this.screen !== 'paused' && this.screen !== 'result') return;
    // Before the start there is nothing to see.
    if (!this.live?.status.elapsed) return;
    this.people.clear();
    if (this.screen === 'match') this.stop();
    this.mistakeOf = team ?? (this.isAgainstFriend ? null : this.team);
    this.send({ type: 'review' });
  }

  closeReplay(): void {
    if (this.screen !== 'replay') return;
    this.replay.close();
    if (this.replayFrom === 'lab') {
      this.ui.returnToLab();
      return this.goHome();
    }
    this.screen = this.replayFrom;
    this.dropPicture();
    for (const team of this.teams) {
      const edges = this.matchEdges.get(team);
      if (edges) this.view.coverMatch(edges, team);
    }
    if (this.live) this.view.push(this.live.scene, this.live.status, performance.now());
    if (this.screen === 'paused') this.ui.showPause(this.settingsHere, this.view.isFree());
    else this.ui.returnToResult();
  }

  changeSettings(changed: Settings): void {
    const before = this.settings;
    // The pause menu knows the camera of this mode, and it may not become the saved one.
    const settings = this.ownCamera ? { ...changed, camera: before.camera } : changed;
    this.settings = settings;
    saveSettings(settings, before);
    this.loaded?.setOptions(this.viewOptions());
    if (settings.robotId !== before.robotId || settings.side !== before.side) this.showRobot();
    if (settings.modeId !== before.modeId && this.screen === 'home') this.playAhead();
    if (settings.driver !== before.driver || settings.keySet !== before.keySet) {
      this.people = this.peopleHere();
    }
    for (const team of this.teams) {
      const pace = paceOf(this.choiceOf(team, settings));
      if (pace !== paceOf(this.choiceOf(team, before))) this.changePace(pace, team);
    }
  }

  /** Without a match the worker may hold one to judge, in which nobody but bots drives. */
  private changePace(pace: Pace, team: Team): void {
    if (this.screen !== 'match' && this.screen !== 'paused') return;
    this.send({ type: 'pace', pace, team });
    this.runToBeat.changePace(pace);
  }

  chooseCamera(camera: CameraMode, team?: Team): void {
    this.view.letGo(team);
    this.setCamera(camera, team);
  }

  private setCamera(camera: CameraMode, team?: Team): void {
    if (this.isAgainstFriend) {
      const chosen = chooseFor(this.settings, sideOf(team), { camera });
      return this.changeSettings({ ...this.settings, ...chosen });
    }
    if (!this.ownCamera) return this.changeSettings({ ...this.settings, camera });
    this.ownCamera = camera;
    this.view.setOptions(this.viewOptions());
  }

  /** The settings with the camera of this mode. */
  private get settingsHere(): Settings {
    return this.ownCamera ? { ...this.settings, camera: this.ownCamera } : this.settings;
  }

  /** What this player has chosen for the match. Two friends have other choices than one alone. */
  private choiceOf(team?: Team, settings = this.settingsHere): FriendSettings {
    return this.isAgainstFriend ? friendOn(settings, sideOf(team)) : settings;
  }

  clearResults(): void {
    this.logbook.clear();
  }

  cover(covered: Covered): void {
    const { covered: before } = this;
    if (before?.left === covered.left && before.bottom === covered.bottom) return;
    this.covered = covered;
    this.showRobot();
  }

  coverMatch(edges: Edges, team = this.team): void {
    this.matchEdges.set(team, edges);
    this.view.coverMatch(edges, team);
  }

  coverReplay(edges: Edges): void {
    if (this.screen === 'replay' || this.screen === 'judging') this.view.coverMatch(edges);
  }

  coverResult(covered: Covered): void {
    if (this.screen !== 'result' || !this.shown) return;
    this.view.goRound(this.lastTree.of(this.shown), covered, this.shown.team);
  }

  private refreshHome(): void {
    if (this.screen !== 'home') return;
    this.ui.showHome(this.settings, this.logbook.known, this.logbook.judged);
    this.playAhead();
  }

  private goHome(): void {
    this.screen = 'home';
    this.ownCamera = undefined;
    this.loaded?.setOptions(this.viewOptions());
    this.refreshHome();
    this.showField();
  }

  /** What stands behind the menu. */
  private showField(): void {
    this.ui.showSpeedHelp(this.withoutCard ? 'no-card' : null);
    clearTimeout(this.robotTimer);
    this.showIdle();
  }

  /** Building a robot takes a moment: the menu answers first, and of many quick changes only the last one is built. */
  private showRobot(): void {
    clearTimeout(this.robotTimer);
    this.robotTimer = window.setTimeout(() => {
      if (this.screen === 'home') this.showIdle();
    }, ANSWER_MS);
  }

  private showIdle(): void {
    const { robotId, side } = this.settings;
    this.loaded?.showIdle(robotId, { covered: this.covered, team: side });
  }

  private viewOptions(): ViewOptions {
    const { quality, pieceLook } = this.settingsHere;
    const picture = ({ camera, level }: FriendSettings) => ({ camera, aimGuide: level !== 'hard' });
    if (!this.isAgainstFriend || this.screen === 'home') {
      return { quality, pieceLook, ...picture(this.settingsHere) };
    }
    const friend = picture(this.choiceOf(TEAM_AT.right));
    return { quality, pieceLook, ...picture(this.choiceOf()), friend };
  }

  private keyUp(event: KeyboardEvent): void {
    this.hear(event);
    this.people.release(event.code);
    this.replay.release(event.code);
    this.judge.release(event.code);
  }

  private hear(event: KeyboardEvent): void {
    if (!event.shiftKey) this.people.releaseShift();
    // Alt alone takes the keys to the menu of the browser. It is close to the keys of both.
    if (event.key === 'Alt' && this.screen === 'match' && this.people.areTwo)
      event.preventDefault();
  }

  private keyDown(event: KeyboardEvent): void {
    this.hear(event);
    const isMatch = this.screen === 'match';
    const areTwo = isMatch && this.people.areTwo;
    const isShortcut = event.ctrlKey || event.altKey || event.metaKey;
    // One of two people may hold such a key by mistake, and that takes no key from the other one.
    if (isShortcut && !areTwo) return;
    // Some browsers go to the page before with this key, and the match would be gone.
    if (event.code === PAGE_KEYS.back) event.preventDefault();
    // Tab lies beside Q. It would take the keys out of the page, and that stops the match for both.
    if (event.code === 'Tab' && (isMatch || this.screen === 'loading')) event.preventDefault();
    if (isMatch && this.people.press(event.code, event.repeat)) return event.preventDefault();
    // Whoever holds a key when the match opens drives from the first step. A tap before is over.
    if (this.screen === 'loading' && this.people.press(event.code, true))
      return event.preventDefault();
    if (event.code !== PAGE_KEYS.pause) {
      if (this.screen === 'replay') return this.keyInReplay(event);
      if (this.screen === 'judging') return this.keyInJudging(event);
    }
    const act = this.pageKey(event.code);
    // For Ctrl and H the browser would open its history, in the middle of the match.
    if (act && isShortcut) event.preventDefault();
    if (!event.repeat) act?.();
  }

  /** What a key of the page does now, or null when it is none. */
  private pageKey(code: string): (() => void) | null {
    if (code === PAGE_KEYS.pause) return () => this.stopOrGoOn();
    if (code === PAGE_KEYS.replay) return () => this.openReplay();
    if (code === PAGE_KEYS.back) return () => this.rewindByKey();
    if (this.screen !== 'match') return null;
    if (code === PAGE_KEYS.help) return () => this.toggleKeys();
    // With the letters the usual key of the list drives a robot.
    const { penalties } = this.people.areTwo ? keySet(this.settings.keySet).both : PAGE_KEYS;
    if (code === penalties) return () => this.ui.toggleLog();
    const wish = this.people.wish(code);
    if (!wish) return null;
    if (wish.for === 'camera') return () => this.nextCamera(wish.team);
    return () => this.send({ type: 'rescue' });
  }

  /** For two the key lies beside one that places the cone, so they have to stop the match first. */
  private rewindByKey(): void {
    if (this.screen === 'paused' || !this.people.areTwo) this.rewind();
  }

  private stopOrGoOn(): void {
    if (this.screen === 'match') this.pause();
    else if (this.screen === 'paused') this.resume();
    else if (this.screen === 'replay') this.closeReplay();
    else if (this.screen === 'judging') this.judge.togglePause();
  }

  /** A button that was reached with Tab answers to these keys itself. */
  private isForButton(event: KeyboardEvent): boolean {
    const { play, playRight } = REPLAY_KEYS;
    const isOnButton = event.target instanceof HTMLButtonElement;
    if (!isOnButton || (event.code !== play && event.code !== playRight)) return false;
    // It is still down from the match, in which it gripped.
    if (event.repeat) event.preventDefault();
    return true;
  }

  private keyInJudging(event: KeyboardEvent): void {
    if (!this.isForButton(event) && this.judge.press(event.code, event.repeat))
      event.preventDefault();
  }

  private keyInReplay(event: KeyboardEvent): void {
    if (this.isForButton(event)) return;
    if (this.replay.press(event.code, event.repeat)) event.preventDefault();
    else if (event.code === PAGE_KEYS.camera && !event.repeat) this.nextCamera();
  }

  /**
   * Until the player chooses, the keys are shown up to the end of the first whole match. Two people
   * have other keys than one, so for them it is the first one that two have played.
   */
  private get showsKeys(): boolean {
    const { keyBar } = this.settings;
    if (keyBar !== 'auto') return keyBar === 'shown';
    const isLikeThis = (result: SavedResult): boolean =>
      isForTwo(result) === this.people.areTwo && wasWhole(result);
    return !this.logbook.known.results.some(isLikeThis);
  }

  private toggleKeys(): void {
    this.changeSettings({ ...this.settings, keyBar: this.showsKeys ? 'hidden' : 'shown' });
    this.ui.showKeys(this.showsKeys);
  }

  private speedHelp({ remaining }: SessionStatus, isLate: boolean): SpeedHelp | null {
    const { fps, quality } = this.view.stats();
    // A match that runs slower than its clock feels like a slow picture, and the same helps.
    const rate = isLate ? 0 : fps;
    if (this.screen !== 'match' || !this.speed.update(rate, remaining, performance.now()))
      return null;
    if (this.withoutCard) return 'no-card';
    return quality === 'fast' ? 'slow-at-lowest' : 'slow';
  }

  /** The first press only brings back the camera that the player left by hand. */
  nextCamera(team?: Team): void {
    this.dropPicture();
    if (this.screen === 'replay') return this.replay.nextCamera();
    if (this.view.letGo(team)) return;
    const { camera } = this.choiceOf(team);
    this.setCamera(CAMERAS[(CAMERAS.indexOf(camera) + 1) % CAMERAS.length]!, team);
    this.ui.updateSettings(this.settingsHere);
  }

  private canLookAround(): boolean {
    const lookable: readonly Screen[] = ['home', 'match', 'paused', 'replay', 'judging'];
    return this.loaded !== null && lookable.includes(this.screen);
  }

  /** It opens as soon as the view is there. */
  private expect(coming: Coming): void {
    this.next = coming;
    if (this.isDrawn) this.prepare(coming);
  }

  /** Draws its field, behind the note that it is coming. */
  private prepare(coming: Coming): void {
    if (this.screen !== 'loading') return;
    this.isDrawn = false;
    this.view.load(coming.setup, this.teams);
    coming.arrange();
    this.view.firstPicture().then(
      () => {
        this.isDrawn = true;
        if (this.next !== coming) return this.next ? this.prepare(this.next) : undefined;
        this.next = null;
        if (this.screen === 'loading') coming.begin();
      },
      (error: unknown) => this.fail(String(error), 'view'),
    );
  }

  /** The display, the clock and the keys come with the picture, so that nobody drives blind. */
  private begin({ setup, options, first }: Ready): void {
    this.live = null;
    this.screen = 'match';
    this.ui.showMatch(this.mode, this.settingsHere, this.step, this.isCrew);
    this.runToBeat.start(this.mode, options, setup);
    this.ui.showKeys(this.showsKeys);
    this.speed.start();
    this.lastTree.start();
    this.ui.showSpeedHelp(null);
    // The next status comes only after one more picture, and a slow computer needs long for that.
    this.showStatus(first.status);
    // The window may have lost its focus while the match was loading.
    if (!document.hasFocus()) this.pause();
  }

  private showStatus(status: SessionStatus): void {
    const isFriendFree = this.isAgainstFriend && this.view.isFree(TEAM_AT.right);
    this.ui.updateMatch(status, this.view.isFree(), isFriendFree);
  }

  private receive(message: FromWorker): void {
    this.waiting = false;
    if (message.type === 'error') return this.fail(message.message);
    if (message.type === 'ready') {
      this.judge.meet(message);
      // On a slow computer the field of the match before can still be on its way.
      const isWanted = this.mode.isJudged
        ? this.judge.field === message
        : message.options.modeId === this.mode.id;
      if (this.screen === 'loading' && isWanted) this.openMatch(message);
      return;
    }
    if (message.type === 'truth') return this.judge.learn(message);
    if (this.screen === 'judging') return this.hearJudged(message);
    if (message.type === 'review') return this.showReplay(message);
    if (message.type === 'scene') return this.replay.receive(message);
    if (message.type !== 'update') return;
    if (this.screen !== 'match' && this.screen !== 'paused') return;
    const { status, scene, events, moments, result } = message.update;
    if (this.live && status.rewinds > this.live.status.rewinds) {
      this.ui.forgetAfter(status.elapsed);
      this.view.forget();
      this.lastTree.forgetAfter(status.elapsed);
    }
    this.live = { scene, status };
    this.view.push(scene, status, performance.now());
    const { drill } = this.mode;
    // In most drills nobody counts points. A penalty still matters.
    const isAboutPoints = !drill || drill.situations;
    this.view.celebrate(isAboutPoints ? moments : moments.filter(({ kind }) => kind === 'penalty'));
    this.lastTree.watch(moments);
    this.showStatus(status);
    this.checkPath(status);
    this.runToBeat.watch(status, scene);
    this.ui.showSpeedHelp(this.speedHelp(status, message.isSlow));
    if (events.length > 0) this.ui.addEvents(events);
    if (moments.length > 0) this.ui.addMoments(moments);
    // Ended during the countdown: there is nothing to count.
    if (result?.seconds === 0) return this.goHome();
    if (result) {
      const before = { ...this.logbook.known, steps: this.stepsBefore };
      const { result: kept, ...entry } = this.logbook.add(result, this.mode);
      // Played once more, it is a match like any other.
      if (this.step && proves(kept, this.step)) this.step = null;
      this.screen = 'result';
      this.shown = sideToShow(result);
      const now = this.logbook.known;
      // Nobody has failed a step that came along on the way.
      const step = pathOf(now).find(({ skill }) => skill === this.asked);
      this.ui.showResult(result, {
        ...entry,
        before,
        now,
        step: step && !step.isDone ? step : null,
        settings: this.settings,
      });
    }
    if (message.isBehind && !result) this.ask();
  }

  /** Its field is there. */
  private openMatch(ready: Ready): void {
    const { setup, first } = ready;
    const { isJudged } = this.mode;
    this.expect({
      setup,
      arrange: () => {
        this.view.push(first.scene, first.status, performance.now());
        if (isJudged) this.view.lookOver('field');
      },
      begin: () => (isJudged ? this.beginJudged() : this.begin(ready)),
    });
  }

  private beginJudged(): void {
    this.live = null;
    this.screen = 'judging';
    this.judge.open();
    if (!document.hasFocus()) this.pause();
  }

  private hearJudged(message: FromWorker): void {
    if (message.type === 'scene') this.judge.receive(message);
    else if (message.type === 'review') this.judge.review(message);
  }

  private showReplay(review: Extract<FromWorker, { type: 'review' }>): void {
    if (this.screen !== 'paused' && this.screen !== 'result') return;
    this.replayFrom = this.screen;
    this.screen = 'replay';
    const { mode, mistakeOf } = this;
    // A bot has chosen none: its scenes are seen from where the player looks.
    const cameraOf = (team: Team): CameraMode => this.choiceOf(team).camera;
    this.replay.open(review, { mode, team: this.team, mistakeOf, cameraOf });
  }

  /** Bots drive in it. Whoever opened it wants to see the plan, so the camera shows the whole side. */
  private showLabMatch({ choice, setup, from, first, ...review }: LabReview): void {
    if (this.screen !== 'home') return;
    const mode = getMode(modeOf(choice));
    const team = TEAM_AT.left;
    const camera = 'top';
    this.mode = mode;
    this.team = team;
    this.screen = 'loading';
    clearTimeout(this.robotTimer);
    this.loaded?.setOptions(this.viewOptions());
    this.ui.showLoading();
    this.expect({
      setup,
      arrange: () => {
        this.view.show(first.scene, first.status);
        this.view.lookFrom(camera);
      },
      begin: () => {
        this.replayFrom = 'lab';
        this.screen = 'replay';
        const cameraOf = (): CameraMode => camera;
        this.replay.open(review, { mode, team, mistakeOf: null, cameraOf, watchFrom: from });
      },
    });
  }

  /** Kept at this moment: a step that is done stays done, whatever happens in the rest of the match. */
  private checkPath(status: SessionStatus): void {
    if (this.people.areTwo) return;
    const reached = this.pathWatch.see(status);
    for (const { id } of reached) this.logbook.reach(id);
    if (!this.step || !reached.includes(this.step)) return;
    // The match goes on, and so does the path, as far as this match can take it.
    this.step = this.pathWatch.next(this.logbook.known);
    this.ui.showStepReached(this.step);
  }

  /** The engine's own words help a developer, not a student. */
  private fail(details: string, what: 'physics' | 'view' = 'physics'): void {
    console.error(`The ${what} stopped:`, details);
    this.screen = 'error';
    this.judge.forget();
    this.send({ type: 'stop' });
    this.ui.showError(what);
  }

  private send(message: ToWorker): void {
    this.worker.postMessage(message);
  }

  /** One input at a time. On a slow computer the match then runs late, but the keys never do. */
  private ask(): void {
    if (this.screen !== 'match' || this.waiting) return;
    this.waiting = true;
    this.send({ type: 'input', hands: this.people.takeHands() });
  }

  private readonly draw = (nowMs: number): void => {
    requestAnimationFrame(this.draw);
    this.ask();
    this.replay.draw(nowMs);
    this.judge.draw(nowMs);
    if (this.isDrawn) this.view.render(nowMs);
  };
}
