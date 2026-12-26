import type { Pace, PlayerInput } from '../control/types';
import { PACES } from '../progress';
import { Checkpoints, packTrack, Recorder, type Track } from '../replay';
import { length } from '../shared/math';
import type {
  RobotCommand,
  RobotState,
  SceneFrame,
  World,
  WorldSetup,
  WorldState,
} from '../sim/types';
import type { Team } from '../spec/field';
import { Player, takeSeats, type BotFactory, type PlayerMemory } from './drivers';
import type { Bot } from '../control/bot/types';
import { clipsOf, type Review } from './clips';
import { starsFor, type DrillJudge, type DrillOutcome } from './drill';
import { landedBy } from './landing';
import { getMode } from './list';
import { RestWatcher } from './rest';
import { makeResult } from './result';
import { Scoreboard, type ScoreboardMemory } from './scoreboard';
import { SteadyInstruction } from './steady';
import type {
  DrillResult,
  MatchResult,
  ModeDefinition,
  Moment,
  SessionOptions,
  SessionPhase,
  SessionStatus,
  SessionUpdate,
} from './types';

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
/** Longer than any match. Practice without a clock forgets what is older. */
const KEEP_SECONDS = 300;

/**
 * All that a match knows from the moments before, apart from the world. A mode with a judge or a bot
 * has more of it, and there nobody goes back: a rival cannot be asked to forget, and a drill is
 * started again with one key.
 */
interface SessionMemory {
  readonly played: number;
  readonly fastest: Pace;
  readonly player: PlayerMemory;
  readonly board: ScoreboardMemory;
  readonly rest: number;
}

export const allowsRewind = ({
  opponent,
  drill,
}: Pick<ModeDefinition, 'opponent' | 'drill'>): boolean => !opponent && !drill;

/** One match from the countdown to the result. It counts time in physics steps, never in clock time. */
export class Session {
  /** Every picture so far, with what the display showed at that moment. */
  readonly recording: Recorder<SessionStatus>;
  /** Null in a mode in which nobody goes back. */
  private readonly checkpoints: Checkpoints<SessionMemory> | null;
  private readonly board: Scoreboard;
  private readonly rest: RestWatcher;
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
  private readonly instruction = new SteadyInstruction();
  private outcome: DrillOutcome | null = null;
  private pace: Pace;
  /** The fastest one so far. */
  private fastest: Pace;
  private rewinds = 0;

  /** Fails when the mode or a robot does not exist or the physics cannot start. */
  static async create(
    options: SessionOptions,
    makeWorld: WorldFactory,
    makeBot?: BotFactory,
  ): Promise<Session> {
    const mode = getMode(options.modeId);
    const chosen = mode.opponent ? options : { ...options, opponent: undefined };
    const player = new Player(chosen.team, chosen);
    const seats = takeSeats(chosen, player, makeBot);
    const setup = mode.createSetup(chosen);
    const world = await makeWorld(chosen.breakdowns ? { ...setup, breakdowns: true } : setup);
    return new Session(chosen, mode, player, seats, world);
  }

  private constructor(
    private readonly options: SessionOptions,
    private readonly mode: ModeDefinition,
    private readonly player: Player,
    private readonly seats: ReadonlyMap<Team, Bot>,
    private readonly world: World,
  ) {
    this.recording = new Recorder(world, KEEP_SECONDS);
    this.checkpoints = allowsRewind(mode) ? new Checkpoints(world, KEEP_SECONDS) : null;
    this.pace = options.pace ?? 'full';
    this.fastest = this.pace;
    // Without a clock there is nothing to count down to.
    this.phase = mode.seconds === null ? 'running' : 'countdown';
    this.state = world.observe();
    const goesOn = world.setup.robots.some(({ before }) => before !== undefined);
    this.board = new Scoreboard(this.state, options.treeValue, goesOn);
    this.rest = new RestWatcher(this.state, world.rate);
    this.judge = mode.drill?.createJudge(options, this.board.scores) ?? null;
    this.record();
  }

  /** Can be called more often than `step`: no key press gets lost. */
  setInput(input: PlayerInput): void {
    this.player.setInput(input);
  }

  /** The player may change the speed of the robot in the middle of a match. */
  setPace(pace: Pace): void {
    this.player.setPace(pace);
    this.pace = pace;
    this.fastest = faster(pace, this.fastest);
  }

  /** The player asks the team to lift the robot free. */
  rescue(): void {
    this.player.rescue();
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
    // The speed is a setting: it stays as the player has chosen it since.
    this.fastest = faster(this.pace, memory.fastest);
    this.player.restore(memory.player);
    this.board.restore(memory.board);
    this.rest.restore(memory.rest, this.state);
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
    return look && { time: look.time, scene: look.scene, status: look.note };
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
    this.player.forgetPresses();
  }

  update(): SessionUpdate {
    const { result } = this;
    this.result = null;
    const { events, moments } = this.board.takeNews();
    return {
      status: this.status(),
      scene: this.world.frame(),
      events,
      moments: this.shown(moments),
      result,
    };
  }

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
    this.judge?.update(this.state, events, this.board.scores);
    const seconds = this.mode.seconds ?? Infinity;
    if (this.played === this.stepsIn(seconds - LAST_SECONDS)) this.announceLastSeconds();
    // Last, because it keeps this moment with all that belongs to it.
    this.record(events.length > 0);
    if (this.judge?.outcome || this.played >= this.stepsIn(seconds)) this.enter('settling');
  }

  /**
   * The robots are off and penalties for play have stopped, but robots still roll and pieces still
   * fall. All of them have to rest: otherwise a piece that rolls far away would decide whether a
   * robot gets as far as a tree.
   */
  private settle(): void {
    this.advance({});
    const over = this.rest.isReached || this.steps >= this.stepsIn(SETTLE_SECONDS);
    this.board.settle(this.state, this.elapsed, over);
    if (over && this.judge?.settle) this.outcome = this.judge.settle(this.board.scores);
    this.record(over);
    if (!over) return;
    this.enter('finished');
    const options = { ...this.options, pace: this.fastest };
    const played = { seconds: this.elapsed, rewinds: this.rewinds };
    const { damage } = this.own;
    this.result = makeResult(options, played, this.board, {
      damage: damage && { hardHits: damage.hardHits, worn: damage.worn },
      drill: this.drillResult(),
    });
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
    const { played, fastest, player, board, rest } = this;
    return { played, fastest, player: player.save(), board: board.save(), rest: rest.save() };
  }

  /** Points decide nothing in a drill, so nobody leads by them. */
  private shown(moments: readonly Moment[]): readonly Moment[] {
    return this.judge ? moments.filter(({ kind }) => kind !== 'lead') : moments;
  }

  private drillResult(): DrillResult | undefined {
    const { outcome } = this;
    const { drill } = this.mode;
    if (!drill || !outcome) return undefined;
    const { value } = outcome;
    return {
      ...outcome,
      stars: starsFor(drill, { ...this.options, pace: this.fastest }, value),
      ...(drill.situations && { situation: drill.situations.of(this.options.seed).id }),
      ...(drill.ghost && value !== null && { track: this.trackOf(value) }),
    };
  }

  /** The way of the player's robot in the last seconds of play: a run ends the drill. */
  private trackOf(seconds: number): Track {
    const start = this.elapsed - seconds;
    const robot = this.world.setup.robots.findIndex(({ team }) => team === this.options.team);
    const poseAt = (time: number) => this.recording.lookAt(start + time)!.scene.robots[robot]!;
    return packTrack(this.options.robotId, { seconds, poseAt });
  }

  private askDrivers(): Partial<Record<Team, RobotCommand>> {
    const commands: Partial<Record<Team, RobotCommand>> = {};
    for (const [team, driver] of this.seats) {
      const { command, rescue } = driver.update(this.state, 1 / this.world.rate);
      commands[team] = command;
      if (rescue) this.world.rescue(team);
    }
    return commands;
  }

  private advance(commands: Partial<Record<Team, RobotCommand>>): void {
    this.world.step(commands);
    this.state = this.world.observe();
    this.rest.update(this.state);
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

  /** The player's robot. */
  private get own(): RobotState {
    return this.state.robots.find(({ team }) => team === this.options.team)!;
  }

  private get elapsed(): number {
    return this.played / this.world.rate;
  }

  private status(): SessionStatus {
    const { seconds } = this.mode;
    const { phase, board, state } = this;
    const { team, velocity, current, toolPoint, gripClosed, rescueIn } = this.own;
    const held = board.held(state, team);
    return {
      phase,
      pace: this.fastest,
      countdown: phase === 'countdown' ? this.waits - this.steps / this.world.rate : 0,
      elapsed: this.elapsed,
      remaining: seconds === null ? null : seconds - this.elapsed,
      scores: board.scores,
      robot: {
        team,
        speed: length(velocity),
        current,
        toolPoint,
        gripClosed,
        carrying: held.length,
        cones: held.filter(({ kind }) => kind === 'cone').length,
        rescueIn,
        isStuckOnBumper: this.player.isStuckOnBumper,
        wayOffCone: this.player.wayOffCone,
        wayFree: this.player.wayFree,
        loose: board.loose(state, team),
      },
      ...(this.own.damage && {
        damage: Object.fromEntries(state.robots.map(({ team, damage }) => [team, damage])),
      }),
      ...(this.judge && {
        drill: this.instruction.hold(this.judge.status, this.elapsed, this.outcome !== null),
      }),
      rewinds: this.rewinds,
      canRewind: this.canRewind,
    };
  }
}

const faster = (one: Pace, other: Pace): Pace =>
  PACES.indexOf(one) > PACES.indexOf(other) ? one : other;
