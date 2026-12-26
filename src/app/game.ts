/** Connects the picture, the menus, the keyboard and the physics worker. */
import { keySet, PAGE_KEYS, REPLAY_KEYS } from '../control';
import type { Pace } from '../control/types';
import { allowsCrew, isBot, MODES, getMode } from '../modes';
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
  isForTwo,
  loadSettings,
  nextToJudge,
  paceOf,
  pathOf,
  proves,
  saveSettings,
  type CameraMode,
  type SavedResult,
  type Settings,
  type Skill,
} from '../progress';
import { createGameView } from '../render';
import type { Covered, Edges, GameView, ViewOptions } from '../render/types';
import { ROBOTS } from '../robots';
import { MEASURED } from '../robots/measured';
import type { Team } from '../spec/field';
import { createGameUi } from '../ui';
import type { GameUi, SpeedHelp, UiActions } from '../ui/types';
import { drawsWithoutCard } from './graphics-card';
import { JudgeRoom } from './judge-room';
import { Laboratory, type LabReview } from './laboratory';
import { LastTree } from './last-tree';
import { Logbook } from './logbook';
import { PathWatch } from './path-watch';
import { People, TEAM_AT } from './people';
import { followPointer } from './pointer';
import type { FromWorker, ToWorker } from './protocol';
import { ReplayRoom } from './replay-room';
import { RunToBeat } from './run-to-beat';
import { SpeedWatch } from './speed-watch';

type Screen = 'home' | 'loading' | 'match' | 'paused' | 'replay' | 'result' | 'judging' | 'error';

/** Long enough for the menu to draw what was chosen. */
const ANSWER_MS = 60;

/** Played until the clock said 0:00. Free practice has no clock, and a drill is no match. */
const wasWhole = ({ modeId, seconds }: SavedResult): boolean =>
  MODES.some(
    ({ id, drill, seconds: whole }) =>
      id === modeId && !drill && whole !== null && seconds >= whole,
  );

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
  private readonly view: GameView;
  private readonly ui: GameUi;
  private settings: Settings = loadSettings();
  /** Only while a mode is played that starts in a camera of its own. The saved one stays as it is. */
  private ownCamera: CameraMode | undefined;
  private readonly logbook = new Logbook(() => this.refreshHome());
  private readonly runToBeat: RunToBeat;
  private screen: Screen = 'home';
  private mode: ModeDefinition = MODES[0]!;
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
  private readonly withoutCard: boolean;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, version: string) {
    const data = { modes: MODES, robots: ROBOTS, measured: MEASURED, version };
    this.ui = createGameUi(root, data, this);
    this.view = createGameView(canvas, this.viewOptions());
    this.runToBeat = new RunToBeat(this.ui, this.view, this.logbook);
    this.replay = new ReplayRoom(this.ui, this.view, (message) => {
      if (this.replayFrom === 'lab' && message.type === 'look') this.lab.look(message.time);
      else this.send(message);
    });
    this.lab = new Laboratory({
      show: (view) => this.ui.showLab(view),
      open: (review) => this.showLabMatch(review),
      see: (scene) => this.replay.receive(scene),
    });
    this.judge = new JudgeRoom(this.ui, this.view, (message) => this.send(message), this.logbook);
    this.withoutCard = drawsWithoutCard(canvas);
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
    this.worker.onerror = (event) => this.fail(event.message);

    const resize = (): void => this.view.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', resize);
    resize();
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
      letGo: (at) => this.view.letGo(this.view.playerAt(at)),
    });

    this.goHome();
    requestAnimationFrame(this.draw);
  }

  start(modeId: string, stepId?: string, crew = false): void {
    const { robotId, level, treeValue, breakdowns, botSkill, side } = this.settings;
    this.mode = getMode(modeId);
    // A match needs the whole computer, also one that bots play.
    this.lab.stop();
    if (this.mode.isJudged) return this.startJudged(this.nextToJudge);
    this.judge.forget();
    this.team = this.isAgainstFriend ? TEAM_AT.left : side;
    this.ownCamera = this.mode.camera;
    this.screen = 'loading';
    this.view.setOptions(this.viewOptions());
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
      pace: paceOf(this.settings),
      treeValue,
      breakdowns,
      team: this.team,
      seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
      opponent: this.opponent(),
      crew: this.isCrew,
    };
    this.send({ type: 'start', options });
  }

  /** Bots drive both robots, so there is nothing to choose but the number of the match. */
  private startJudged(number: number): void {
    this.screen = 'loading';
    this.step = null;
    this.isCrew = false;
    this.team = TEAM_AT.left;
    this.people = People.alone(this.team);
    this.ui.showLoading();
    this.judge.prepare(number);
    this.openJudged();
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
      ? { robotId: friend.robotId, level: friend.level, pace: paceOf(friend) }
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
    this.start(this.mode.id, this.step?.id, this.isCrew);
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

  rescue(team?: Team): void {
    if (this.screen === 'match') this.send({ type: 'rescue', team });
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
    this.view.setOptions(this.viewOptions());
    if (settings.robotId !== before.robotId || settings.side !== before.side) this.showRobot();
    if (settings.modeId !== before.modeId && this.screen === 'home') this.playAhead();
    if (settings.driver !== before.driver || settings.keySet !== before.keySet) {
      this.people = this.peopleHere();
    }
    const pace = paceOf(settings);
    if (pace !== paceOf(before)) this.changePace(pace);
    const friendPace = paceOf(settings.friend);
    if (this.isAgainstFriend && friendPace !== paceOf(before.friend)) {
      this.send({ type: 'pace', pace: friendPace, team: TEAM_AT.right });
    }
  }

  private changePace(pace: Pace): void {
    this.send({ type: 'pace', pace });
    const isPlaying = this.screen === 'match' || this.screen === 'paused';
    if (isPlaying) this.runToBeat.changePace(pace);
  }

  chooseCamera(camera: CameraMode, team?: Team): void {
    this.view.letGo(team);
    this.setCamera(camera, team);
  }

  private setCamera(camera: CameraMode, team?: Team): void {
    if (this.isFriend(team)) {
      const { friend } = this.settings;
      return this.changeSettings({ ...this.settings, friend: { ...friend, camera } });
    }
    if (!this.ownCamera) return this.changeSettings({ ...this.settings, camera });
    this.ownCamera = camera;
    this.view.setOptions(this.viewOptions());
  }

  /** The settings with the camera of this mode. */
  private get settingsHere(): Settings {
    return this.ownCamera ? { ...this.settings, camera: this.ownCamera } : this.settings;
  }

  private isFriend(team?: Team): boolean {
    return this.isAgainstFriend && team === TEAM_AT.right;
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
    this.view.setOptions(this.viewOptions());
    this.refreshHome();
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
    this.view.showIdle(robotId, { covered: this.covered, team: side });
  }

  private viewOptions(): ViewOptions {
    const { quality, pieceLook, friend, ...player } = this.settingsHere;
    const picture = ({ camera, level }: typeof friend) => ({ camera, aimGuide: level !== 'hard' });
    return {
      quality,
      pieceLook,
      ...picture(player),
      ...(this.isAgainstFriend && this.screen !== 'home' && { friend: picture(friend) }),
    };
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
    const isShortcut = event.ctrlKey || event.altKey || event.metaKey;
    // One of two people may hold such a key by mistake, and that takes no key from the other one.
    if (this.screen === 'match' && (!isShortcut || this.people.areTwo)) {
      if (this.people.press(event.code, event.repeat)) return event.preventDefault();
    }
    if (isShortcut) return;
    if (event.code === PAGE_KEYS.pause && !event.repeat) {
      if (this.screen === 'match') this.pause();
      else if (this.screen === 'paused') this.resume();
      else if (this.screen === 'replay') this.closeReplay();
      else if (this.screen === 'judging') this.judge.togglePause();
      return;
    }
    if (this.screen === 'replay') return this.keyInReplay(event);
    if (this.screen === 'judging') return this.keyInJudging(event);
    if (!event.repeat && event.code === PAGE_KEYS.replay) return this.openReplay();
    if (!event.repeat && event.code === PAGE_KEYS.back) return this.rewind();
    if (this.screen !== 'match' || event.repeat) return;
    if (event.code === PAGE_KEYS.help) return this.toggleKeys();
    const wish = this.people.wish(event.code);
    if (wish?.for === 'camera') this.nextCamera(wish.team);
    else if (wish) this.rescue(wish.team);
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
    const { camera } = this.isFriend(team) ? this.settings.friend : this.settingsHere;
    this.setCamera(CAMERAS[(CAMERAS.indexOf(camera) + 1) % CAMERAS.length]!, team);
    this.ui.updateSettings(this.settingsHere);
  }

  private canLookAround(): boolean {
    return ['home', 'match', 'paused', 'replay', 'judging'].includes(this.screen);
  }

  private receive(message: FromWorker): void {
    this.waiting = false;
    if (message.type === 'error') return this.fail(message.message);
    if (message.type === 'ready') {
      this.judge.meet(message);
      if (this.screen !== 'loading') return;
      if (this.mode.isJudged) return this.openJudged();
      // On a slow computer the field of the match before can still be on its way.
      if (message.options.modeId !== this.mode.id) return;
      this.view.load(message.setup, this.teams);
      this.live = null;
      this.screen = 'match';
      this.ui.showMatch(this.mode, this.settingsHere, this.step, this.isCrew);
      this.runToBeat.start(this.mode, message.options, message.setup);
      this.ui.showKeys(this.showsKeys);
      this.speed.start();
      this.lastTree.start();
      this.ui.showSpeedHelp(null);
      // The window may have lost its focus while the match was loading.
      if (!document.hasFocus()) this.pause();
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
    }
    this.live = { scene, status };
    this.view.push(scene, status, performance.now());
    // In a drill nobody counts points. A penalty still matters.
    this.view.celebrate(
      this.mode.drill ? moments.filter(({ kind }) => kind === 'penalty') : moments,
    );
    this.lastTree.watch(moments);
    const isFriendFree = this.isAgainstFriend && this.view.isFree(TEAM_AT.right);
    this.ui.updateMatch(status, this.view.isFree(), isFriendFree);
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

  /** As soon as its field is there. */
  private openJudged(): void {
    const { setup } = this.judge;
    if (!setup) return;
    this.view.load(setup, this.teams);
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
    const { camera } = this.settingsHere;
    this.replay.open(review, { mode, team: this.team, mistakeOf, camera });
  }

  /** Bots drive in it. Whoever opened it wants to see the plan, so the camera shows the whole side. */
  private showLabMatch({ choice, setup, from, ...review }: LabReview): void {
    if (this.screen !== 'home') return;
    this.mode = getMode(modeOf(choice));
    this.replayFrom = 'lab';
    this.screen = 'replay';
    clearTimeout(this.robotTimer);
    this.view.setOptions(this.viewOptions());
    this.view.load(setup, [TEAM_AT.left]);
    this.replay.open(review, {
      ...{ mode: this.mode, team: TEAM_AT.left, mistakeOf: null },
      ...{ camera: 'top', watchFrom: from },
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
  private fail(details: string): void {
    console.error('The physics stopped:', details);
    this.screen = 'error';
    this.judge.forget();
    this.send({ type: 'stop' });
    this.ui.showError();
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
    this.view.render(nowMs);
  };
}
