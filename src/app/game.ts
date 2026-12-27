/** Connects the picture, the menus, the keyboard and the physics worker. */
import { keySet, TEAM_AT } from '../control';
import type { Pace } from '../control/types';
import { hasSpectators, MODES, getMode } from '../modes';
import { judging, MATCHES } from '../modes/judging';
import { modeOf } from '../modes/lab';
import type { OwnTeam } from '../modes/tournament';
import { tournamentMatch } from '../modes/tournament/match';
import {
  DEFAULT_SETTINGS,
  SKILLS,
  loadSettings,
  nextToJudge,
  paceOf,
  saveSettings,
  type CameraMode,
  type Settings,
  type Volume,
} from '../progress';
import type { Covered, Edges, GameView } from '../render/types';
import { ROBOTS } from '../robots';
import { MEASURED } from '../robots/measured';
import type { WorldSetup } from '../sim/types';
import { createSoundView, type Listeners, type SoundView } from '../sound';
import type { Team } from '../spec/field';
import { createGameUi } from '../ui';
import type { GameUi, ShownRobot, UiActions } from '../ui/types';
import { Backdrop } from './backdrop';
import { JudgeRoom } from './judge-room';
import { Laboratory, type LabReview } from './laboratory';
import { Logbook } from './logbook';
import { MatchRoom, type House, type Plan } from './match-room';
import { PageKeys, type KeyActions, type Screen } from './page-keys';
import { followPointer } from './pointer';
import type { FromWorker, ToWorker } from './protocol';
import { ReplayRoom } from './replay-room';
import { Stage } from './stage';
import { TournamentDesk } from './tournament-desk';

type Ready = Extract<FromWorker, { type: 'ready' }>;

/** Bots drive, so one robot is as loud as the other. */
const onlyWatching = ({ robots }: WorldSetup): Listeners => ({
  players: [TEAM_AT.left, TEAM_AT.right].filter((team) => robots.some((one) => one.team === team)),
});

export class Game implements UiActions, KeyActions {
  readonly replay: ReplayRoom;
  readonly lab: Laboratory;
  readonly judge: JudgeRoom;
  /** The last one stays until the next one is chosen. */
  private match: MatchRoom;
  private readonly house: House;
  private readonly worker: Worker;
  private readonly stage: Stage;
  private readonly sound: SoundView;
  private readonly ui: GameUi;
  private settings: Settings = loadSettings();
  /** What the key for the sound goes back to. */
  private lastVolume: Volume = this.settings.volume || DEFAULT_SETTINGS.volume;
  private readonly logbook = new Logbook(() => this.refreshHome());
  private readonly desk = new TournamentDesk(() => this.refreshHome());
  private screen: Screen = 'home';
  private replayFrom: 'paused' | 'result' | 'lab' = 'paused';
  /** Whose mistake the replay begins with. */
  private mistakeOf: Team | null = null;
  /** The worker still works on the last input. */
  private waiting = false;
  /** Escape was pressed while the field was on its way. */
  private stopsAtOnce = false;
  /** Ends a drag of the picture. */
  private readonly dropPicture: () => void;
  private readonly backdrop = new Backdrop(
    () => this.stage.view,
    () => this.settings,
    () => this.screen === 'home',
  );
  /** What the match display hides of the picture. */
  private readonly matchEdges = new Map<Team, Edges>();

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, version: string) {
    const data = { modes: MODES, robots: ROBOTS, measured: MEASURED, version };
    this.ui = createGameUi(root, data, this);
    this.ui.setTextSize(this.settings.textSize);
    this.sound = createSoundView(this.settings.volume);
    const { sound } = this;
    this.stage = new Stage(canvas, sound, {
      settings: () => this.settings,
      options: () => this.match.viewOptions(this.screen === 'home'),
      rem: () => this.ui.rem(),
      isLoading: () => this.screen === 'loading',
      arrived: () => this.screen === 'home' && this.showField(),
      opened: () => this.stopsAtOnce && this.stopAgain(),
      fail: (error) => this.fail(String(error), 'view'),
    });
    this.house = {
      ui: this.ui,
      stage: this.stage,
      sound,
      logbook: this.logbook,
      desk: this.desk,
      settings: () => this.settings,
      changeSettings: (settings) => this.changeSettings(settings),
    };
    this.match = new MatchRoom(this.house, { mode: MODES[0]!, team: TEAM_AT.left });
    const view = (): GameView => this.view;
    const send = (message: ToWorker): void => this.send(message);
    const ask = (message: ToWorker): void => {
      if (this.replayFrom === 'lab' && message.type === 'look') this.lab.look(message.time);
      else this.send(message);
    };
    this.replay = new ReplayRoom(this.ui, view, ask, sound);
    this.lab = new Laboratory({
      show: (known) => this.ui.showLab(known),
      open: (review) => this.showLabMatch(review),
      see: (scene) => this.replay.receive(scene),
    });
    this.judge = new JudgeRoom(this.ui, view, send, sound, this.logbook);
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
    this.worker.onerror = (event) => this.fail(event.message);

    window.addEventListener('resize', () => this.stage.resize());
    const keys = new PageKeys(this, () => {
      const { screen, match, settings } = this;
      return { screen, people: match.people, keys: keySet(settings.keySet) };
    });
    window.addEventListener('keydown', (event) => keys.down(event));
    window.addEventListener('keyup', (event) => keys.up(event));
    window.addEventListener('blur', () => {
      this.pause();
      this.replay.letGo();
    });
    // Ctrl is beside the keys for driving, and Ctrl and W close the page at once.
    window.addEventListener('beforeunload', (event) => {
      if (this.screen === 'match' && this.match.mode.seconds !== null) event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    // Escape may only give the screen back, without telling the page. The player meant a break.
    document.addEventListener('fullscreenchange', () => document.fullscreenElement ?? this.pause());

    this.dropPicture = followPointer(canvas, {
      turn: (right, down, from) =>
        this.canLookAround() && this.view.turn(right, down, this.view.playerAt(from)),
      zoom: (factor, x, y) => this.canLookAround() && this.view.zoom(factor, x, y),
      letGo: (at) => this.stage.view?.letGo(this.view.playerAt(at)),
    });

    this.goHome();
    requestAnimationFrame(this.draw);
    this.stage.load();
  }

  /** For all that happens in a match: none begins before the view is there. */
  private get view(): GameView {
    return this.stage.view!;
  }

  start(modeId: string, stepId?: string, crew = false, seed?: number): void {
    const mode = getMode(modeId);
    if (mode.isTournament) return this.goHome(true);
    if (mode.isJudged) return this.startJudged(this.nextToJudge);
    const { botSkill } = this.settings;
    // Against another bot than the one of the step, it is a match like any other.
    const step = SKILLS.find(({ id, bot }) => id === stepId && (bot ?? botSkill) === botSkill);
    // The path is about one person.
    this.load({ mode, crew: crew && !step, step, seed });
  }

  playSituation(seed = this.match.nextSeed(this.match.seed)): void {
    const { mode, step } = this.match;
    this.start(mode.id, step?.id, false, seed);
  }

  playTournament(crew = false): void {
    const own = this.ownTeam(crew);
    const { robotId, treeValue, crew: isCrew } = this.desk.today(own);
    const next = this.desk.start(own);
    // Another tab may have played the last match meanwhile.
    if (!next) return this.goHome(true);
    if (robotId !== this.settings.robotId) this.changeSettings({ ...this.settings, robotId });
    const plan = { mode: tournamentMatch, crew: isCrew, round: next, seed: next.seed };
    this.load(plan, treeValue);
  }

  renewTournament(): void {
    this.desk.renew();
    this.refreshHome();
  }

  /** Whoever would begin a tournament now. */
  private ownTeam(crew: boolean): OwnTeam {
    const { robotId, treeValue } = this.settings;
    return { robotId, treeValue, crew };
  }

  private load(plan: Omit<Plan, 'team'>, treeValue = this.settings.treeValue): void {
    // A match needs the whole computer, also one that bots play.
    this.lab.stop();
    this.judge.forget();
    const team = plan.mode.opponent === 'friend' ? TEAM_AT.left : this.settings.side;
    this.enter({ ...plan, team, crowd: hasSpectators(plan.mode) });
    this.send({ type: 'start', options: this.match.options(treeValue) });
  }

  /** The menu gives way to the note that the match is coming. */
  private enter(plan: Plan): void {
    this.match = new MatchRoom(this.house, plan);
    this.screen = 'loading';
    this.stopsAtOnce = false;
    this.stage.forget();
    this.stage.refresh();
    this.ui.showLoading();
  }

  /** Bots drive both robots, so there is nothing to choose but the number of the match. */
  private startJudged(number: number): void {
    this.lab.stop();
    this.enter({ mode: judging, team: TEAM_AT.left });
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

  pause(): void {
    this.match.people.clear();
    if (this.screen === 'judging') this.judge.setPaused(true);
    if (this.screen !== 'match') return;
    this.stop();
    this.ui.showPause(this.match.settings, this.view.isFree());
  }

  private stop(): void {
    this.screen = 'paused';
    this.dropPicture();
    this.send({ type: 'pause', paused: true });
    this.view.pause(true);
    this.sound.pause(true);
  }

  /** Nothing has opened yet that could stand still. */
  stopAtOnce(): void {
    this.stopsAtOnce = true;
  }

  /** What Escape does on the screen that has just opened. */
  private stopAgain(): void {
    if (this.screen === 'replay') this.closeReplay();
    else this.pause();
  }

  resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'match';
    this.match.people.clear();
    this.ui.hidePause();
    this.send({ type: 'pause', paused: false });
    this.view.pause(false);
    this.sound.pause(false);
  }

  restart(): void {
    const { mode, round, step, isCrew, seed } = this.match;
    if (round) return this.playTournament(isCrew);
    if (mode.isJudged) return this.startJudged(this.judge.current);
    // The same situation again. Everywhere else the pieces lie in new places.
    this.start(mode.id, step?.id, isCrew, mode.drill?.situations && seed);
  }

  finish(): void {
    this.resume();
    if (this.screen === 'match') this.send({ type: 'finish' });
  }

  quit(): void {
    const { mode, round } = this.match;
    // A match to judge stays there: perhaps somebody comes back to it.
    if (mode.isJudged) this.judge.close();
    else this.send({ type: 'stop' });
    this.goHome(round !== null);
  }

  rewind(): void {
    const isPlaying = this.screen === 'match' || this.screen === 'paused';
    if (isPlaying && this.match.live?.status.canRewind) this.send({ type: 'rewind' });
  }

  /** It opens when the worker has answered. */
  openReplay(team?: Team): void {
    if (this.screen !== 'match' && this.screen !== 'paused' && this.screen !== 'result') return;
    const { match } = this;
    // Before the start there is nothing to see.
    if (!match.live?.status.elapsed) return;
    match.people.clear();
    if (this.screen === 'match') this.stop();
    this.mistakeOf = team ?? (match.isAgainstFriend ? null : match.team);
    this.send({ type: 'review' });
  }

  closeReplay(): void {
    if (this.screen !== 'replay') return;
    this.replay.close();
    this.sound.pause(true);
    if (this.replayFrom === 'lab') {
      this.ui.returnToLab();
      return this.goHome();
    }
    this.screen = this.replayFrom;
    this.dropPicture();
    const { teams, live, settings } = this.match;
    for (const team of teams) {
      const edges = this.matchEdges.get(team);
      if (edges) this.view.coverMatch(edges, team);
    }
    if (live) this.view.push(live.scene, live.status, performance.now());
    if (this.screen === 'paused') this.ui.showPause(settings, this.view.isFree());
    else this.ui.returnToResult();
  }

  changeSettings(changed: Settings): void {
    const { match, settings: before } = this;
    const settings = match.withSavedCamera(changed);
    this.settings = settings;
    saveSettings(settings, before);
    this.stage.refresh();
    this.sound.setVolume(settings.volume);
    if (settings.textSize !== before.textSize) {
      this.ui.setTextSize(settings.textSize);
      this.stage.resize();
    }
    this.lastVolume = settings.volume || this.lastVolume;
    if (settings.robotId !== before.robotId || settings.side !== before.side) {
      this.backdrop.showSoon();
    }
    if (settings.modeId !== before.modeId && this.screen === 'home') this.playAhead();
    if (settings.driver !== before.driver || settings.keySet !== before.keySet) {
      match.changeKeys();
    }
    for (const team of match.teams) {
      const pace = paceOf(match.choiceOf(team));
      if (pace !== paceOf(match.choiceOf(team, before))) this.changePace(pace, team);
    }
  }

  toggleSound(): void {
    const volume = this.settings.volume ? 0 : this.lastVolume;
    this.changeSettings({ ...this.settings, volume });
    this.refreshHome();
    this.ui.updateSettings(this.match.settings);
  }

  /** Without a match the worker may hold one to judge, in which nobody but bots drives. */
  private changePace(pace: Pace, team: Team): void {
    if (this.screen !== 'match' && this.screen !== 'paused') return;
    this.send({ type: 'pace', pace, team });
    this.match.changePace(pace);
  }

  chooseCamera(camera: CameraMode, team?: Team): void {
    this.match.chooseCamera(camera, team);
  }

  clearResults(): void {
    this.logbook.clear();
    this.desk.renew();
  }

  cover(covered: Covered, guest?: ShownRobot | null): void {
    this.backdrop.cover(covered, guest);
  }

  coverMatch(edges: Edges, team = this.match.team): void {
    this.matchEdges.set(team, edges);
    this.view.coverMatch(edges, team);
  }

  coverReplay(edges: Edges): void {
    if (this.screen === 'replay' || this.screen === 'judging') this.view.coverMatch(edges);
  }

  coverResult(covered: Covered): void {
    if (this.screen === 'result') this.match.goRound(covered);
  }

  private refreshHome(): void {
    if (this.screen !== 'home') return;
    const { known, judged } = this.logbook;
    this.ui.showHome(this.settings, known, judged, this.desk.today(this.ownTeam(false)));
    this.playAhead();
  }

  private goHome(isTournament = false): void {
    this.screen = 'home';
    this.sound.pause(true);
    this.match.forgetCamera();
    this.stage.refresh();
    this.refreshHome();
    if (isTournament) this.ui.openTournament();
    this.showField();
  }

  /** What stands behind the menu. */
  private showField(): void {
    this.ui.showSpeedHelp(this.stage.withoutCard ? 'no-card' : null);
    this.backdrop.show();
  }

  toggleLog(): void {
    this.ui.toggleLog();
  }

  askRescue(): void {
    this.send({ type: 'rescue' });
  }

  toggleKeys(): void {
    const { match } = this;
    this.changeSettings({ ...this.settings, keyBar: match.showsKeys ? 'hidden' : 'shown' });
    this.ui.showKeys(match.showsKeys);
  }

  nextCamera(team?: Team): void {
    this.dropPicture();
    if (this.screen === 'replay') this.replay.nextCamera();
    else this.match.nextCamera(team);
  }

  private canLookAround(): boolean {
    const lookable: readonly Screen[] = ['home', 'match', 'paused', 'replay', 'judging'];
    return this.stage.view !== null && lookable.includes(this.screen);
  }

  private begin(ready: Ready): void {
    this.screen = 'match';
    this.match.begin(ready);
    // The window may have lost its focus while the match was loading.
    if (!document.hasFocus()) this.pause();
  }

  private receive(message: FromWorker): void {
    this.waiting = false;
    if (message.type === 'error') return this.fail(message.message);
    if (message.type === 'ready') {
      this.judge.meet(message);
      // On a slow computer the field of the match before can still be on its way.
      const { mode } = this.match;
      const isWanted = mode.isJudged
        ? this.judge.field === message
        : message.options.modeId === mode.id;
      if (this.screen === 'loading' && isWanted) this.openMatch(message);
      return;
    }
    if (message.type === 'truth') return this.judge.learn(message);
    if (this.screen === 'judging') return this.hearJudged(message);
    if (message.type === 'review') return this.showReplay(message);
    if (message.type === 'scene') return this.replay.receive(message);
    if (message.type !== 'update') return;
    if (this.screen !== 'match' && this.screen !== 'paused') return;
    this.match.receive(message, this.screen === 'paused');
    const { result } = message.update;
    // Ended during the countdown: there is nothing to count.
    if (result?.seconds === 0) return this.goHome();
    if (result) {
      this.screen = 'result';
      this.match.conclude(result);
    }
  }

  /** Its field is there. */
  private openMatch(ready: Ready): void {
    const { setup, first } = ready;
    const { mode, teams, crowd } = this.match;
    const { isJudged } = mode;
    this.stage.open({
      setup,
      teams,
      listeners: isJudged ? onlyWatching(setup) : { players: teams, crowd },
      arrange: () => {
        this.view.push(first.scene, first.status, performance.now());
        if (isJudged) this.view.lookOver('field');
      },
      begin: () => (isJudged ? this.beginJudged() : this.begin(ready)),
    });
  }

  private beginJudged(): void {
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
    const { match, mistakeOf } = this;
    const { mode, team } = match;
    // A bot has chosen none: its scenes are seen from where the player looks.
    const cameraOf = (of: Team): CameraMode => match.choiceOf(of).camera;
    this.replay.open(review, { mode, team, mistakeOf, cameraOf });
  }

  /** Bots drive in it. Whoever opened it wants to see the plan, so the camera shows the whole side. */
  private showLabMatch({ choice, setup, from, first, ...review }: LabReview): void {
    if (this.screen !== 'home') return;
    this.enter({ mode: getMode(modeOf(choice)), team: TEAM_AT.left });
    const { mode, team, teams } = this.match;
    const camera = 'top';
    this.stage.open({
      setup,
      teams,
      listeners: onlyWatching(setup),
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
    this.send({ type: 'input', hands: this.match.people.takeHands() });
  }

  private readonly draw = (nowMs: number): void => {
    requestAnimationFrame(this.draw);
    if (this.screen === 'match' && this.match.thrift.skips(nowMs)) return this.view.leaveOut(nowMs);
    this.ask();
    this.replay.draw(nowMs);
    this.judge.draw(nowMs);
    this.stage.draw(nowMs);
  };
}
