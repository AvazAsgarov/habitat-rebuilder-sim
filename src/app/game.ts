/** Connects the picture, the menus, the keyboard and the physics worker. */
import { KEYS, PAGE_KEYS, REPLAY_KEYS } from '../control';
import type { Pace } from '../control/types';
import { MODES, getMode, nextSituation } from '../modes';
import type { ModeDefinition, SessionOptions, SessionStatus, SessionUpdate } from '../modes/types';
import {
  CAMERAS,
  PACES,
  SKILLS,
  bestResult,
  bestRun,
  clearBestRuns,
  clearResults,
  clearSteps,
  followBestRuns,
  followResults,
  followSteps,
  isOutdated,
  isReached,
  isSaved,
  keepBestRun,
  keepStep,
  loadBestRuns,
  loadResults,
  loadSettings,
  loadSteps,
  paceOf,
  pathOf,
  proves,
  saveResult,
  saveSettings,
  type BestRun,
  type CameraMode,
  type Evidence,
  type SavedResult,
  type Settings,
  type Skill,
} from '../progress';
import { createGameView } from '../render';
import type { Covered, Edges, GameView, ViewOptions } from '../render/types';
import { ROBOTS } from '../robots';
import { MEASURED } from '../robots/measured';
import type { Vec3 } from '../shared/math';
import type { SceneFrame } from '../sim/types';
import { createGameUi } from '../ui';
import type { GameUi, SpeedHelp, UiActions } from '../ui/types';
import { drawsWithoutCard } from './graphics-card';
import { HeldKeys } from './keyboard';
import { followPointer } from './pointer';
import { LastTree } from './last-tree';
import type { FromWorker, ToWorker } from './protocol';
import { Race } from './race';
import { ReplayRoom } from './replay-room';
import { SpeedWatch } from './speed-watch';

type Screen = 'home' | 'loading' | 'match' | 'paused' | 'replay' | 'result' | 'error';

/** Long enough for the menu to draw what was chosen. */
const ANSWER_MS = 60;

/** Played until the clock said 0:00. Free practice has no clock, and a drill is no match. */
const wasWhole = ({ modeId, seconds }: SavedResult): boolean =>
  MODES.some(
    ({ id, drill, seconds: whole }) =>
      id === modeId && !drill && whole !== null && seconds >= whole,
  );

const isFaster = (pace: Pace, than: Pace = 'full'): boolean =>
  PACES.indexOf(pace) > PACES.indexOf(than);

export class Game implements UiActions {
  readonly replay: ReplayRoom;
  private readonly keys = new HeldKeys(KEYS);
  private readonly worker: Worker;
  private readonly view: GameView;
  private readonly ui: GameUi;
  private settings: Settings = loadSettings();
  /** Only while a mode is played that starts in a camera of its own. The saved one stays as it is. */
  private ownCamera: CameraMode | undefined;
  private results: readonly SavedResult[] = loadResults();
  private bestRuns: readonly BestRun[] = loadBestRuns();
  private steps: readonly string[] = loadSteps();
  private screen: Screen = 'home';
  private mode: ModeDefinition = MODES[0]!;
  /** The step of the path that the match is played for, until it is done. */
  private step: Skill | null = null;
  /** The steps that were done before this match. */
  private stepsBefore: readonly string[] = [];
  /** The options of this match, with the fastest speed so far: that is the one its result counts for. */
  private played: SessionOptions | null = null;
  /** The place of the player's robot in every frame. */
  private seat = 0;
  /** Only in a drill that takes the time, and with a best run to compare with. */
  private race: Race | null = null;
  /** The match as it stands. A replay shows its past, and then it has to come back. */
  private live: Pick<SessionUpdate, 'scene' | 'status'> | null = null;
  private replayFrom: 'paused' | 'result' = 'paused';
  /** The worker still works on the last input. */
  private waiting = false;
  private robotTimer = 0;
  /** Ends a drag of the picture. */
  private readonly dropPicture: () => void;
  /** What the menu hides of the picture. */
  private covered: Covered | undefined;
  /** What the match display hides of it. */
  private matchEdges: Edges | null = null;
  private readonly speed = new SpeedWatch();
  private readonly lastTree = new LastTree();
  /** The tree beside the result; null for the robot. */
  private shownTree: Vec3 | null = null;
  private readonly withoutCard: boolean;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, version: string) {
    const data = { modes: MODES, robots: ROBOTS, measured: MEASURED, version };
    this.ui = createGameUi(root, data, this);
    this.view = createGameView(canvas, this.viewOptions());
    this.replay = new ReplayRoom(this.ui, this.view, (message) => this.send(message));
    this.withoutCard = drawsWithoutCard(canvas);
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
    this.worker.onerror = (event) => this.fail(event.message);

    const resize = (): void => this.view.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', resize);
    resize();
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => {
      this.keys.release(event.code);
      this.replay.release(event.code);
    });
    window.addEventListener('blur', () => {
      this.pause();
      this.replay.letGo();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    // Escape may only give the screen back, without telling the page. The player meant a break.
    document.addEventListener('fullscreenchange', () => document.fullscreenElement ?? this.pause());

    this.dropPicture = followPointer(canvas, {
      turn: (right, down) => this.canLookAround() && this.view.turn(right, down),
      zoom: (factor, x, y) => this.canLookAround() && this.view.zoom(factor, x, y),
      letGo: () => this.view.letGo(),
    });

    followResults((results) => {
      this.results = results;
      this.refreshHome();
    });
    followBestRuns((runs) => {
      this.bestRuns = runs;
      this.refreshHome();
    });
    followSteps((steps) => {
      this.steps = steps;
      this.refreshHome();
    });

    this.goHome();
    requestAnimationFrame(this.draw);
  }

  start(modeId: string, stepId?: string, seed?: number): void {
    const { robotId, level, treeValue, breakdowns, botRobot, botSkill } = this.settings;
    this.mode = getMode(modeId);
    this.ownCamera = this.mode.camera;
    this.view.setOptions(this.viewOptions());
    // Against another bot than the one of the step, it is a match like any other.
    this.step =
      SKILLS.find(({ id, bot }) => id === stepId && (bot ?? botSkill) === botSkill) ?? null;
    this.stepsBefore = this.steps;
    this.screen = 'loading';
    this.ui.showLoading();
    this.keys.clear();
    const options: SessionOptions = {
      modeId,
      robotId,
      level,
      pace: paceOf(this.settings),
      treeValue,
      breakdowns,
      team: 'blue',
      seed: seed ?? this.nextSeed(),
      opponent: { robotId: botRobot === 'same' ? robotId : botRobot, skill: botSkill },
    };
    this.send({ type: 'start', options });
  }

  nextSituation(): void {
    this.start(this.mode.id, this.step?.id, this.nextSeed(this.played?.seed));
  }

  /** In a drill with situations the seed decides which one it is. `after` was played just now. */
  private nextSeed(after?: number): number {
    const { id: modeId, drill } = this.mode;
    const played = { modeId, robotId: this.settings.robotId, pace: paceOf(this.settings) };
    const known =
      drill?.situations && nextSituation(drill.situations, this.bestRuns, played, after);
    return known ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
  }

  pause(): void {
    this.keys.clear();
    if (this.screen !== 'match') return;
    this.stop();
    this.ui.showPause(this.settingsHere, this.view.isFree);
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
    this.keys.clear();
    this.ui.hidePause();
    this.send({ type: 'pause', paused: false });
    this.view.pause(false);
  }

  restart(): void {
    // The same situation again. Everywhere else the pieces lie in new places.
    const seed = this.mode.drill?.situations && this.played?.seed;
    this.start(this.mode.id, this.step?.id, seed);
  }

  finish(): void {
    this.resume();
    if (this.screen === 'match') this.send({ type: 'finish' });
  }

  quit(): void {
    this.send({ type: 'stop' });
    this.goHome();
  }

  rescue(): void {
    if (this.screen === 'match') this.send({ type: 'rescue' });
  }

  rewind(): void {
    const isPlaying = this.screen === 'match' || this.screen === 'paused';
    if (isPlaying && this.live?.status.canRewind) this.send({ type: 'rewind' });
  }

  /** It opens when the worker has answered. */
  openReplay(): void {
    if (this.screen !== 'match' && this.screen !== 'paused' && this.screen !== 'result') return;
    // Before the start there is nothing to see.
    if (!this.live?.status.elapsed) return;
    this.keys.clear();
    if (this.screen === 'match') this.stop();
    this.send({ type: 'review' });
  }

  closeReplay(): void {
    if (this.screen !== 'replay') return;
    this.replay.close();
    this.screen = this.replayFrom;
    this.dropPicture();
    if (this.matchEdges) this.view.coverMatch(this.matchEdges);
    if (this.live) this.view.push(this.live.scene, this.live.status, performance.now());
    if (this.screen === 'paused') this.ui.showPause(this.settingsHere, this.view.isFree);
    else this.ui.returnToResult();
  }

  changeSettings(changed: Settings): void {
    const before = this.settings;
    // The pause menu knows the camera of this mode, and it may not become the saved one.
    const settings = this.ownCamera ? { ...changed, camera: before.camera } : changed;
    this.settings = settings;
    saveSettings(settings, before);
    this.view.setOptions(this.viewOptions());
    if (settings.robotId !== before.robotId) this.showRobot();
    const pace = paceOf(settings);
    if (pace !== paceOf(before)) this.changePace(pace);
  }

  private changePace(pace: Pace): void {
    this.send({ type: 'pace', pace });
    const isPlaying = this.screen === 'match' || this.screen === 'paused';
    if (!isPlaying || !this.played || !isFaster(pace, this.played.pace)) return;
    this.played = { ...this.played, pace };
    this.showRunToBeat();
  }

  chooseCamera(camera: CameraMode): void {
    this.view.letGo();
    this.setCamera(camera);
  }

  private setCamera(camera: CameraMode): void {
    if (!this.ownCamera) return this.changeSettings({ ...this.settings, camera });
    this.ownCamera = camera;
    this.view.setOptions(this.viewOptions());
  }

  /** The settings with the camera of this mode. */
  private get settingsHere(): Settings {
    return this.ownCamera ? { ...this.settings, camera: this.ownCamera } : this.settings;
  }

  clearResults(): void {
    clearResults();
    clearBestRuns();
    clearSteps();
    this.results = [];
    this.bestRuns = [];
    this.steps = [];
  }

  cover(covered: Covered): void {
    const { covered: before } = this;
    if (before?.left === covered.left && before.bottom === covered.bottom) return;
    this.covered = covered;
    this.showRobot();
  }

  coverMatch(edges: Edges): void {
    this.matchEdges = edges;
    this.view.coverMatch(edges);
  }

  coverReplay(edges: Edges): void {
    if (this.screen === 'replay') this.view.coverMatch(edges);
  }

  coverResult(covered: Covered): void {
    if (this.screen === 'result') this.view.goRound(this.shownTree, covered);
  }

  private get known(): Evidence {
    return { results: this.results, runs: this.bestRuns, steps: this.steps };
  }

  private refreshHome(): void {
    if (this.screen === 'home') this.ui.showHome(this.settings, this.known);
  }

  private goHome(): void {
    this.screen = 'home';
    this.ownCamera = undefined;
    this.view.setOptions(this.viewOptions());
    this.refreshHome();
    this.ui.showSpeedHelp(this.withoutCard ? 'no-card' : null);
    clearTimeout(this.robotTimer);
    this.view.showIdle(this.settings.robotId, { covered: this.covered });
  }

  /** Building a robot takes a moment: the menu answers first, and of many quick changes only the last one is built. */
  private showRobot(): void {
    clearTimeout(this.robotTimer);
    this.robotTimer = window.setTimeout(() => {
      if (this.screen !== 'home') return;
      this.view.showIdle(this.settings.robotId, { covered: this.covered });
    }, ANSWER_MS);
  }

  private viewOptions(): ViewOptions {
    const { quality, pieceLook, camera, level } = this.settingsHere;
    return { quality, pieceLook, camera, aimGuide: level !== 'hard' };
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === PAGE_KEYS.pause && !event.repeat) {
      if (this.screen === 'match') this.pause();
      else if (this.screen === 'paused') this.resume();
      else if (this.screen === 'replay') this.closeReplay();
      return;
    }
    if (this.screen === 'replay') return this.keyInReplay(event);
    if (!event.repeat && event.code === PAGE_KEYS.replay) return this.openReplay();
    if (!event.repeat && event.code === PAGE_KEYS.back) return this.rewind();
    if (this.screen !== 'match') return;
    if (this.keys.press(event.code, event.repeat)) event.preventDefault();
    else if (event.repeat) return;
    else if (event.code === PAGE_KEYS.camera) this.nextCamera();
    else if (event.code === PAGE_KEYS.rescue) this.rescue();
    else if (event.code === PAGE_KEYS.help) this.toggleKeys();
  }

  private keyInReplay(event: KeyboardEvent): void {
    // A button that was reached with Tab answers to Space itself.
    const isOnButton = event.target instanceof HTMLButtonElement;
    if (event.code === REPLAY_KEYS.play && isOnButton) return;
    if (this.replay.press(event.code, event.repeat)) event.preventDefault();
    else if (event.code === PAGE_KEYS.camera && !event.repeat) this.nextCamera();
  }

  /** Until the player chooses, the keys are shown up to the end of the first whole match. */
  private get showsKeys(): boolean {
    const { keyBar } = this.settings;
    return keyBar === 'auto' ? !this.results.some(wasWhole) : keyBar === 'shown';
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
  nextCamera(): void {
    this.dropPicture();
    if (this.screen === 'replay') return this.replay.nextCamera();
    if (this.view.letGo()) return;
    this.setCamera(CAMERAS[(CAMERAS.indexOf(this.settingsHere.camera) + 1) % CAMERAS.length]!);
    this.ui.updateSettings(this.settingsHere);
  }

  private canLookAround(): boolean {
    return ['home', 'match', 'paused', 'replay'].includes(this.screen);
  }

  private receive(message: FromWorker): void {
    this.waiting = false;
    if (message.type === 'error') return this.fail(message.message);
    if (message.type === 'ready') {
      if (this.screen !== 'loading') return;
      this.view.load(message.setup, [message.options.team]);
      this.live = null;
      this.played = message.options;
      this.seat = message.setup.robots.findIndex(({ team }) => team === message.options.team);
      this.screen = 'match';
      this.ui.showMatch(this.mode, this.settingsHere, this.step);
      this.showRunToBeat();
      this.ui.showKeys(this.showsKeys);
      this.speed.start();
      this.lastTree.start(message.options.team);
      this.ui.showSpeedHelp(null);
      // The window may have lost its focus while the match was loading.
      if (!document.hasFocus()) this.pause();
      return;
    }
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
    const { drill } = this.mode;
    // In most drills nobody counts points. A penalty still matters.
    const isAboutPoints = !drill || drill.situations;
    this.view.celebrate(isAboutPoints ? moments : moments.filter(({ kind }) => kind === 'penalty'));
    this.lastTree.watch(moments);
    this.ui.updateMatch(status, this.view.isFree);
    this.checkStep(status);
    this.showGap(status, scene);
    this.ui.showSpeedHelp(this.speedHelp(status, message.isSlow));
    if (events.length > 0) this.ui.addEvents(events);
    if (moments.length > 0) this.ui.addMoments(moments);
    // Ended during the countdown: there is nothing to count.
    if (result?.seconds === 0) return this.goHome();
    if (result) {
      const best = bestResult(this.results, result);
      const situation = result.drill?.situation;
      const bestBefore = bestRun(this.bestRuns, { ...result, situation });
      const before = { ...this.known, steps: this.stepsBefore };
      // Two new situations have nothing in common that could be compared.
      const isKept = !situation || drill?.situations?.prepared.some(({ id }) => id === situation);
      if (drill && isKept) {
        this.bestRuns = keepBestRun(result, drill.measure.better, new Date(), this.bestRuns);
      }
      this.results = saveResult(result, new Date(), this.results);
      // Played once more, it is a match like any other.
      if (this.step && proves(this.results[0]!, this.step)) this.step = null;
      this.screen = 'result';
      this.shownTree = this.lastTree.in(result);
      const saved = isSaved(this.results[0]!);
      const step = pathOf(this.known).find(({ skill }) => skill === this.step);
      this.ui.showResult(result, {
        best,
        bestRun: bestBefore,
        before,
        now: this.known,
        step: step && !step.isDone ? step : null,
        saved,
        settings: this.settings,
      });
    }
    if (message.isBehind && !result) this.ask();
  }

  private showReplay(review: Extract<FromWorker, { type: 'review' }>): void {
    if (this.screen !== 'paused' && this.screen !== 'result') return;
    this.replayFrom = this.screen;
    this.screen = 'replay';
    this.replay.open(review, this.played!.team, this.mode, this.settingsHere.camera);
  }

  /** The best run on this course drives along, unless the robots of its version drove differently. */
  private showRunToBeat(): void {
    const { drill } = this.mode;
    const { pace = 'full', ...options } = this.played!;
    const situation = drill?.situations?.of(options.seed).id;
    const best = drill ? bestRun(this.bestRuns, { ...options, pace, situation }) : null;
    const rival = best && !isOutdated(best) ? best : null;
    this.view.setGhost((drill?.ghost && rival?.track) || null);
    this.race = rival?.steps ? new Race({ ...rival, steps: rival.steps }, drill?.ghost) : null;
    this.ui.showBestRun(best);
  }

  /** Kept at this moment: a step that is done stays done, whatever happens in the rest of the match. */
  private checkStep({ scores, robot, rewinds }: SessionStatus): void {
    const score = this.step && scores[robot.team];
    if (!score || !isReached(this.step!, score, rewinds)) return;
    this.steps = keepStep(this.step!.id, this.steps);
    this.step = null;
    this.ui.showStepReached();
  }

  private showGap({ drill }: SessionStatus, { robots }: SceneFrame): void {
    if (!drill || !this.race) return;
    this.ui.showGap(this.race.update(drill, robots[this.seat]!));
  }

  /** The engine's own words help a developer, not a student. */
  private fail(details: string): void {
    console.error('The physics stopped:', details);
    this.screen = 'error';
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
    this.send({ type: 'input', hands: [this.keys.takeHands()] });
  }

  private readonly draw = (nowMs: number): void => {
    requestAnimationFrame(this.draw);
    this.ask();
    this.replay.draw(nowMs);
    this.view.render(nowMs);
  };
}
