import type { Pace, PlayerInput } from '../control/types';
import { PACES } from '../progress';
import { packTrack, Recorder, type Track } from '../replay';
import { length } from '../shared/math';
import type { RobotCommand, RobotState, World, WorldSetup, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import { Player, takeSeats, type BotFactory } from './drivers';
import type { Bot } from '../control/bot/types';
import { starsFor, type DrillJudge, type DrillOutcome } from './drill';
import { getMode } from './list';
import { RestWatcher } from './rest';
import { makeResult } from './result';
import { Scoreboard } from './scoreboard';
import { SteadyInstruction } from './steady';
import type {
  DrillResult,
  MatchResult,
  ModeDefinition,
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

/** One match from the countdown to the result. It counts time in physics steps, never in clock time. */
export class Session {
  /** Positions, events and saved states so far. */
  readonly recording: Recorder;
  private readonly board: Scoreboard;
  private readonly rest: RestWatcher;
  private phase: SessionPhase;
  /** Steps spent in the present phase. */
  private steps = 0;
  /** Steps played before the end. */
  private played = 0;
  private state: WorldState;
  private result: MatchResult | null = null;
  private readonly judge: DrillJudge | null;
  private readonly instruction = new SteadyInstruction();
  private outcome: DrillOutcome | null = null;
  private fastest: Pace;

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
    this.recording = new Recorder(world);
    this.fastest = options.pace ?? 'full';
    // Without a clock there is nothing to count down to.
    this.phase = mode.seconds === null ? 'running' : 'countdown';
    this.state = world.observe();
    this.board = new Scoreboard(this.state, options.treeValue);
    this.rest = new RestWatcher(this.state, world.rate);
    this.judge = mode.drill?.createJudge(options) ?? null;
    this.recording.record(this.state, []);
  }

  /** Can be called more often than `step`: no key press gets lost. */
  setInput(input: PlayerInput): void {
    this.player.setInput(input);
  }

  /** The player may change the speed of the robot in the middle of a match. */
  setPace(pace: Pace): void {
    this.player.setPace(pace);
    if (PACES.indexOf(pace) > PACES.indexOf(this.fastest)) this.fastest = pace;
  }

  /** The player asks the team to lift the robot free. */
  rescue(): void {
    this.player.rescue();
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
    const { result, judge, board } = this;
    this.result = null;
    const { events, moments } = board.takeNews();
    return {
      status: this.status(),
      scene: this.world.frame(),
      events,
      // Points decide nothing in a drill, so nobody leads by them.
      moments: judge ? moments.filter(({ kind }) => kind !== 'lead') : moments,
      result,
    };
  }

  dispose(): void {
    this.recording.dispose();
    this.world.dispose();
  }

  /** The world stands still until the start, so that its clock is the match clock. */
  private countDown(): void {
    if (this.steps >= this.stepsIn(COUNTDOWN_SECONDS)) this.enter('running');
  }

  private play(): void {
    this.advance(this.askDrivers());
    this.played += 1;
    const events = this.board.watch(this.state);
    this.recording.record(this.state, events);
    this.judge?.update(this.state, events);
    if (this.judge?.outcome) return this.enter('settling');

    const { seconds } = this.mode;
    if (seconds === null) return;
    if (this.played === this.stepsIn(seconds - LAST_SECONDS)) this.announceLastSeconds();
    if (this.played >= this.stepsIn(seconds)) this.enter('settling');
  }

  /**
   * The robots are off and penalties for play have stopped, but robots still roll and pieces still
   * fall. All of them have to rest: otherwise a piece that rolls far away would decide whether a
   * robot gets as far as a tree.
   */
  private settle(): void {
    this.advance({});
    this.recording.record(this.state, []);
    const over = this.rest.isReached || this.steps >= this.stepsIn(SETTLE_SECONDS);
    this.board.settle(this.state, this.elapsed, over);
    if (!over) return;
    this.enter('finished');
    const options = { ...this.options, pace: this.fastest };
    const { damage } = this.own;
    this.result = makeResult(options, this.elapsed, this.board, {
      damage: damage && { hardHits: damage.hardHits, worn: damage.worn },
      drill: this.drillResult(),
    });
  }

  private drillResult(): DrillResult | undefined {
    const { outcome } = this;
    const { drill } = this.mode;
    if (!drill || !outcome) return undefined;
    const { value } = outcome;
    return {
      ...outcome,
      stars: starsFor(drill, { robotId: this.options.robotId, pace: this.fastest }, value),
      ...(drill.ghost && value !== null && { track: this.trackOf(value) }),
    };
  }

  /** The way of the player's robot in the last seconds of play: a run ends the drill. */
  private trackOf(seconds: number): Track {
    const start = this.elapsed - seconds;
    const robot = this.world.setup.robots.findIndex(({ team }) => team === this.options.team);
    const poseAt = (time: number) => this.recording.frameAt(start + time)!.robots[robot]!;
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
    this.board.announce({ kind: 'last-seconds', team, points: 0, rule: null, at: null, time });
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
      countdown: phase === 'countdown' ? COUNTDOWN_SECONDS - this.steps / this.world.rate : 0,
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
    };
  }
}
