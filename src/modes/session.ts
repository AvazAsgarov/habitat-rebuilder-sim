/** One match from the countdown to the result. It counts time in physics steps, never in clock time. */
import type { Standstill } from '../control/bot/types';
import type { Pace, PlayerInput } from '../control/types';
import { Checkpoints, packTrack, Recorder, type Track } from '../replay';
import { isKeepingFree, isTouchFree } from '../rules';
import { isOpening } from '../rules/hands';
import { length } from '../shared/math';
import { robotOf } from '../sim/robot-of';
import type { RobotCommand, SceneFrame, World, WorldSetup, WorldState } from '../sim/types';
import { otherTeam, TEAMS, type Team } from '../spec/field';
import {
  takeSeats,
  type BotFactory,
  type KeyboardDriver,
  type PlayerMemory,
  type Seats,
} from './drivers';
import { clipsOf, type Review } from './clips';
import { starsFor, type Driven, type DrillJudge, type DrillOutcome } from './drill';
import { landedBy } from './landing';
import { getMode } from './list';
import { allowsRewind, optionsFor } from './people';
import { laterBy, RescueWatch, type RescueMemory } from './rescues';
import { RestWatcher } from './rest';
import { makeResult } from './result';
import { Truth } from './judging/truth';
import { Scoreboard, type ScoreboardMemory } from './scoreboard';
import { SteadyInstruction } from './steady';
import {
  isBot,
  type DrillResult,
  type MatchResult,
  type ModeDefinition,
  type Moment,
  type RobotStatus,
  type SessionOptions,
  type SessionPhase,
  type SessionStatus,
  type SessionUpdate,
} from './types';
import { WorkWatch } from './work';

export type WorldFactory = (setup: WorldSetup) => Promise<World>;

const COUNTDOWN_SECONDS = 3;
/** After the end, everything gets this long to come to rest. */
const SETTLE_SECONDS = 3;
/** The moment for a last look at what still lies loose. */
const LAST_SECONDS = 30;
/** Going back leads at least so far: enough to see the mistake coming. */
const REWIND_SECONDS = 5;
/** Afterwards everything stands still for a moment, so that the player finds the keys. */
const RESUME_SECONDS = 1;
/** A moment to go back to is kept this often. */
const CHECKPOINT_SECONDS = 1;
/** The work of the robots is looked at this often. */
const WORK_SECONDS = 0.1;
/** Longer than any match. Practice without a clock forgets what is older. */
const KEEP_SECONDS = 300;

/**
 * All that a match knows from the moments before, apart from the world. A mode with a judge or a bot
 * has more of it, and there nobody goes back: a rival cannot be asked to forget, and a drill is
 * started again with one key.
 */
interface SessionMemory {
  readonly played: number;
  readonly player: PlayerMemory;
  readonly board: ScoreboardMemory;
  readonly rest: number;
  readonly rescues: RescueMemory;
}

export class Session {
  /** Every picture so far, with what the display showed at that moment. */
  readonly recording: Recorder<SessionStatus>;
  /** Null in a mode in which nobody goes back. */
  private readonly checkpoints: Checkpoints<SessionMemory> | null;
  private readonly board: Scoreboard;
  private readonly rest: RestWatcher;
  private readonly rescues: RescueWatch;
  private phase: SessionPhase;
  /** Length of the countdown, in seconds. */
  private waits = COUNTDOWN_SECONDS;
  /** Steps spent in the present phase. */
  private steps = 0;
  /** Steps played before the end. */
  private played = 0;
  private state: WorldState;
  private result: MatchResult | null = null;
  private readonly judge: DrillJudge | null;
  /** What there is to call in a match that the player judges. */
  readonly truth: Truth | null;
  private readonly instruction = new SteadyInstruction();
  private outcome: DrillOutcome | null = null;
  private rewinds = 0;
  /** Only against a bot. Nobody goes back there, so nothing has to be forgotten. */
  private readonly work: ReadonlyMap<Team, WorkWatch>;
  /** Why the bot's robot stands still. */
  private rivalStandstill: Standstill | null = null;

  /** Fails when the mode or a robot does not exist or the physics cannot start. */
  static async create(
    options: SessionOptions,
    makeWorld: WorldFactory,
    makeBot?: BotFactory,
  ): Promise<Session> {
    const mode = getMode(options.modeId);
    const chosen = optionsFor(mode, options);
    const seats = takeSeats(chosen, makeBot);
    const setup = mode.createSetup(chosen);
    const world = await makeWorld(chosen.breakdowns ? { ...setup, breakdowns: true } : setup);
    return new Session(chosen, mode, seats, world);
  }

  private constructor(
    private readonly options: SessionOptions,
    private readonly mode: ModeDefinition,
    private readonly seats: Seats,
    private readonly world: World,
  ) {
    this.recording = new Recorder(world, KEEP_SECONDS);
    // A bot on the player's robot never asks to go back.
    const canGoBack = allowsRewind(mode) && !options.pilot;
    this.checkpoints = canGoBack ? new Checkpoints(world, KEEP_SECONDS) : null;
    // Without a clock there is nothing to count down to.
    this.phase = mode.seconds === null ? 'running' : 'countdown';
    this.state = world.observe();
    const goesOn = world.setup.robots.some(({ before }) => before !== undefined);
    const pointsDecide = !mode.drill || mode.drill.measure.unit === 'points';
    this.board = new Scoreboard(this.state, options.treeValue, pointsDecide, goesOn);
    this.rest = new RestWatcher(this.state, world.rate);
    this.rescues = new RescueWatch(world.rate);
    this.judge = mode.drill?.createJudge(options, this.state, this.board.scores) ?? null;
    this.truth = mode.isJudged ? new Truth() : null;
    const isCompared = !this.judge && !mode.isJudged && options.opponent && isBot(options.opponent);
    this.work = new Map(isCompared ? TEAMS.map((team) => [team, new WorkWatch(WORK_SECONDS)]) : []);
    this.record();
  }

  /** The teams that people drive for, the first player's in front. */
  get teams(): readonly Team[] {
    return [...this.seats.players.keys()];
  }

  /**
   * Can be called more often than `step`: no key press gets lost. Without a team it is for the first
   * player, here and below.
   */
  setInput(input: PlayerInput, team?: Team): void {
    this.playerOf(team).setInput(input);
  }

  /** A player may change the speed of the robot in the middle of a match. */
  setPace(pace: Pace, team?: Team): void {
    this.playerOf(team).setPace(pace);
  }

  /** A player asks the team to lift the robot free. */
  rescue(team?: Team): void {
    this.playerOf(team).rescue();
  }

  /**
   * Goes back to the last kept moment that is at least five seconds old, or to the first one, as if
   * the time since then had never been. Called again, it goes further. False when that is impossible.
   */
  rewind(): boolean {
    if (!this.canRewind) return false;
    const memory = this.checkpoints!.goBack(this.played - this.stepsIn(REWIND_SECONDS))!;
    this.state = this.world.observe();
    this.recording.cut(this.state.time);
    this.played = memory.played;
    this.playerOf().restore(memory.player);
    this.board.restore(memory.board);
    this.rest.restore(memory.rest, this.state);
    this.rescues.restore(memory.rescues);
    this.rewinds += 1;
    this.waits = RESUME_SECONDS;
    this.enter('countdown');
    return true;
  }

  /** The result is out. The recording can still be watched. */
  get isOver(): boolean {
    return this.phase === 'finished';
  }

  /** Everything worth showing so far. */
  get moments(): readonly Moment[] {
    return this.shown(this.board.history);
  }

  /** What can be watched again. */
  review(): Review {
    const { moments, recording, world } = this;
    const { start, end } = recording;
    const kinds = world.setup.pieces.map(({ kind }) => kind);
    const recorded = { kinds, end, sceneAt: (time: number) => recording.lookAt(time)!.scene };
    const clips = clipsOf(moments, { start, end }, (pieces, time) =>
      landedBy(pieces, time, recorded),
    );
    return { clips, moments, start, end };
  }

  /** The picture and the display at a time on the clock of the recording, or at its nearest end. */
  lookAt(time: number): { time: number; scene: SceneFrame; status: SessionStatus } | null {
    const look = this.recording.lookAt(time);
    if (!look) return null;
    const { time: shown, scene, note, noted } = look;
    const rescues = note.rescues && laterBy(note.rescues, shown - noted);
    return { time: shown, scene, status: rescues ? { ...note, rescues } : note };
  }

  /** Ends the match now and counts the score. */
  finish(): void {
    if (this.phase === 'countdown' || this.phase === 'running') this.enter('settling');
  }

  /** Advances the match by one physics step. */
  step(): void {
    this.steps += 1;
    if (this.phase === 'countdown') this.countDown();
    else if (this.phase === 'running') this.play();
    else if (this.phase === 'settling') this.settle();
    // A key pressed before the start or after the end does nothing later.
    for (const player of this.seats.players.values()) player.forgetPresses();
  }

  /** How it stands, and everything new since the last call: news and result are told only once. */
  update(): SessionUpdate {
    const { result } = this;
    this.result = null;
    const { events, moments } = this.board.takeNews();
    return {
      status: this.status(),
      scene: this.world.frame(),
      events,
      moments: this.judge?.tell?.(this.shown(moments)) ?? this.shown(moments),
      result,
    };
  }

  /** Frees the physics. The recording needs none of it, so `review` and `lookAt` still answer. */
  dispose(): void {
    this.checkpoints?.dispose();
    this.world.dispose();
  }

  /** The world stands still until the start, so that its clock is the match clock. */
  private countDown(): void {
    if (this.steps >= this.stepsIn(this.waits)) this.enter('running');
  }

  private play(): void {
    this.advance(this.askDrivers());
    this.played += 1;
    const events = this.board.watch(this.state);
    if (this.played % this.stepsIn(WORK_SECONDS) === 0) this.watchWork();
    this.judge?.update(this.state, events, this.board.scores);
    this.truth?.watch(this.state, events, this.board);
    const seconds = this.mode.seconds ?? Infinity;
    if (this.played === this.stepsIn(seconds - LAST_SECONDS)) this.announceLastSeconds();
    // Last, because it keeps this moment with all that belongs to it.
    this.record(events.length > 0);
    if (this.judge?.outcome || this.played >= this.stepsIn(seconds)) this.enter('settling');
  }

  private watchWork(): void {
    for (const [team, watch] of this.work) {
      watch.see(robotOf(this.state, team), this.board.held(this.state, team).length, this.elapsed);
    }
  }

  /**
   * The robots are off and penalties for play have stopped, but robots still roll and pieces still
   * fall. All of them have to rest: otherwise a piece that rolls far away would decide whether a
   * robot gets as far as a tree.
   */
  private settle(): void {
    this.advance({});
    const over = this.rest.isReached || this.steps >= this.stepsIn(SETTLE_SECONDS);
    const { seconds } = this.mode;
    // Whoever stops a drill leaves everything as it is, also what is in the hand.
    const isTimeUp =
      this.judge !== null || (seconds !== null && this.played >= this.stepsIn(seconds));
    this.board.settle(this.state, this.elapsed, over, isTimeUp);
    if (over && this.judge?.settle) this.outcome = this.judge.settle(this.state, this.board.scores);
    this.record(over);
    if (!over) return;
    this.truth?.finish(this.state, this.board);
    this.enter('finished');
    this.result = makeResult(
      this.optionsPlayed(),
      { seconds: this.elapsed, rewinds: this.rewinds },
      this.board,
      {
        damage: this.damage,
        drill: this.drillResult(),
        work: new Map([...this.work].map(([team, { work }]) => [team, work])),
      },
    );
  }

  /** With the fastest speed of each player: that is the one the result counts for. */
  private optionsPlayed(): SessionOptions & Pick<Driven, 'pace' | 'paces'> {
    const { options } = this;
    const { opponent } = options;
    const { fastest, changes } = this.playerOf();
    const played = { ...options, pace: fastest, ...changes };
    if (!opponent || isBot(opponent)) return played;
    const friend = this.playerOf(otherTeam(options.team));
    return { ...played, opponent: { ...opponent, pace: friend.fastest } };
  }

  private get canRewind(): boolean {
    const start = this.checkpoints?.start ?? null;
    return start !== null && !this.isOver && this.played > start;
  }

  /** `decides`: the referee said something in this step, so a replay may stop here. */
  private record(decides = false): void {
    this.recording.record(this.state.tick, () => this.status(), decides);
    const { checkpoints } = this;
    if (!checkpoints || this.phase === 'settling') return;
    if (this.played % this.stepsIn(CHECKPOINT_SECONDS) === 0) checkpoints.keep(this.remember());
  }

  private remember(): SessionMemory {
    const { played, board, rest, rescues } = this;
    return {
      played,
      player: this.playerOf().save(),
      board: board.save(),
      rest: rest.save(),
      rescues: rescues.save(),
    };
  }

  /** Points decide nothing in a drill, so nobody leads by them. */
  private shown(moments: readonly Moment[]): readonly Moment[] {
    return this.judge ? moments.filter(({ kind }) => kind !== 'lead') : moments;
  }

  private drillResult(): DrillResult | undefined {
    const { outcome } = this;
    const { drill } = this.mode;
    if (!drill || !outcome) return undefined;
    const { mostStars = 3, ...rest } = outcome;
    const { value } = rest;
    const stars = starsFor(drill, this.optionsPlayed(), value);
    return {
      ...rest,
      stars: stars < mostStars ? stars : mostStars,
      ...(drill.situations && { situation: drill.situations.of(this.options.seed).id }),
      ...(drill.ghost && value !== null && { track: this.trackOf(value) }),
    };
  }

  /** The way of the player's robot in the last seconds of play: a run ends the drill. */
  private trackOf(seconds: number): Track {
    const start = this.elapsed - seconds;
    const { robotId, team } = this.options;
    const robot = this.world.setup.robots.findIndex((one) => one.team === team);
    const poseAt = (time: number) => this.recording.lookAt(start + time)!.scene.robots[robot]!;
    return packTrack(robotId, team, { seconds, poseAt });
  }

  private askDrivers(): Partial<Record<Team, RobotCommand>> {
    const commands: Partial<Record<Team, RobotCommand>> = {};
    for (const [team, driver] of this.seats.all) {
      const { command, rescue, standstill = null } = driver.update(this.state, 1 / this.world.rate);
      commands[team] = command;
      if (rescue) this.world.rescue(team);
      if (team !== this.options.team) this.rivalStandstill = standstill;
    }
    return commands;
  }

  private advance(commands: Partial<Record<Team, RobotCommand>>): void {
    this.world.step(commands);
    this.state = this.world.observe();
    this.rest.update(this.state);
    this.rescues.watch(this.state);
  }

  private enter(phase: SessionPhase): void {
    this.phase = phase;
    this.steps = 0;
    if (phase !== 'settling') return;
    this.world.switchOff();
    // Decided at the end of play: what still rolls or falls afterwards is no skill.
    if (this.judge) this.outcome = this.judge.outcome ?? this.judge.finish(this.state);
  }

  private announceLastSeconds(): void {
    const { team } = this.options;
    const time = this.elapsed;
    const nothing = { points: 0, rule: null, at: null, pieces: [] };
    this.board.announce({ kind: 'last-seconds', team, ...nothing, time, since: time });
  }

  private stepsIn(seconds: number): number {
    return Math.round(seconds * this.world.rate);
  }

  private playerOf(team = this.options.team): KeyboardDriver {
    const player = this.seats.players.get(team);
    if (!player) throw new Error(`Nobody at the keyboard drives for ${team}`);
    return player;
  }

  /** Match time played, in seconds. */
  get elapsed(): number {
    return this.played / this.world.rate;
  }

  private status(): SessionStatus {
    const { seconds } = this.mode;
    const { phase, board, damage } = this;
    const { team } = this.options;
    const friend = otherTeam(team);
    const rescues = this.rescues.at(this.state.tick);
    const { rivalStandstill } = this;
    // Two bots have a match of their own, and the board of a drill says other things.
    const isPlayed = this.work.size > 0 && !this.options.pilot;
    return {
      phase,
      pace: this.playerOf().fastest,
      ...this.playerOf().changes,
      countdown: phase === 'countdown' ? this.waits - this.steps / this.world.rate : 0,
      elapsed: this.elapsed,
      remaining: seconds === null ? null : seconds - this.elapsed,
      scores: board.scores,
      robot: this.robotStatus(team),
      ...(this.seats.players.has(friend) && { friend: this.robotStatus(friend) }),
      ...(damage && { damage }),
      ...(isPlayed && rivalStandstill && { rivalStandstill }),
      ...(rescues && { rescues }),
      ...(this.judge && {
        drill: this.instruction.hold(this.judge.status, this.elapsed, this.outcome !== null),
      }),
      rewinds: this.rewinds,
      canRewind: this.canRewind,
    };
  }

  /** Of every robot, in a match in which they can break. */
  private get damage(): SessionStatus['damage'] {
    const { robots } = this.state;
    if (!robots.some(({ damage }) => damage)) return undefined;
    return Object.fromEntries(robots.map(({ team, damage }) => [team, damage]));
  }

  private robotStatus(team: Team): RobotStatus {
    const { board, state } = this;
    const robot = robotOf(state, team);
    const { velocity, current, toolPoint, gripClosed, rescueIn } = robot;
    const player = this.playerOf(team);
    const { isStuckOnBumper, isHandAtBumper, isHandInContainer } = player;
    const { hasFallen, wayOffCone, wayFree, isRescueAsked } = player;
    const held = board.held(state, team);
    return {
      team,
      speed: length(velocity),
      current,
      toolPoint,
      gripClosed,
      isHandOpening: isOpening(state, team),
      isHandShut: board.isHandShut(state, team),
      carrying: held.length,
      cones: held.filter(({ kind }) => kind === 'cone').length,
      rescueIn,
      hasFallen,
      isStuckOnBumper,
      isHandAtBumper,
      isHandInContainer,
      wayOffCone,
      wayFree,
      isRescueAsked,
      isRescueFree: isTouchFree(robot),
      isKeepingFree: this.judge !== null || isKeepingFree(robot),
      loose: board.loose(state, team),
      building: board.building(state, team),
    };
  }
}
