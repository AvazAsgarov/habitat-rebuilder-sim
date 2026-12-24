import { ArmDriver } from '../control';
import type { Action, PlayerInput } from '../control/types';
import { Recorder } from '../replay';
import { getRobot } from '../robots';
import { Referee } from '../rules';
import type { RuleEvent, TeamScore } from '../rules/types';
import { length } from '../shared/math';
import type { RobotCommand, RobotState, World, WorldSetup, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import { getMode } from './list';
import type {
  MatchResult,
  ModeDefinition,
  SessionOptions,
  SessionPhase,
  SessionStatus,
  SessionUpdate,
} from './types';

export type WorldFactory = (setup: WorldSetup) => Promise<World>;
type Scores = Partial<Record<Team, TeamScore>>;

const COUNTDOWN_SECONDS = 3;
/** After the end the pieces get this long to come to rest. */
const SETTLE_SECONDS = 3;
/** A piece slower than this lies still, in m/s. */
const STILL = 0.01;
const SCORE_SECONDS = 0.2;

/** One match from the countdown to the result. It counts time in physics steps, never in clock time. */
export class Session {
  /** Positions, events and saved states so far. */
  readonly recording: Recorder;
  private readonly referee: Referee;
  private phase: SessionPhase;
  /** Steps spent in the present phase. */
  private steps = 0;
  /** Steps played before the end. */
  private played = 0;
  private state: WorldState;
  private held: ReadonlySet<Action> = new Set();
  private pressed = new Set<Action>();
  private readonly log: RuleEvent[] = [];
  /** Events and result that the next update hands over. */
  private news: RuleEvent[] = [];
  private result: MatchResult | null = null;
  private scores: Scores = {};
  private scoredAt = 0;

  /** Fails when the mode or the robot does not exist or the physics cannot start. */
  static async create(options: SessionOptions, makeWorld: WorldFactory): Promise<Session> {
    const mode = getMode(options.modeId);
    const driver = new ArmDriver(getRobot(options.robotId), options.level, options.pace);
    const world = await makeWorld(mode.createSetup(options));
    return new Session(options, mode, driver, world);
  }

  private constructor(
    private readonly options: SessionOptions,
    private readonly mode: ModeDefinition,
    private readonly driver: ArmDriver,
    private readonly world: World,
  ) {
    this.referee = new Referee({ treeValue: options.treeValue });
    this.recording = new Recorder(world);
    // Without a clock there is nothing to count down to.
    this.phase = mode.seconds === null ? 'running' : 'countdown';
    this.state = world.observe();
    this.recording.record(this.state, []);
    this.countScores();
  }

  /** Can be called more often than `step`: no key press gets lost. */
  setInput({ held, pressed }: PlayerInput): void {
    this.held = held;
    for (const action of pressed) this.pressed.add(action);
  }

  rescue(): void {
    if (this.phase === 'running') this.world.rescue(this.options.team);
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
    this.pressed.clear();
  }

  update(): SessionUpdate {
    const age = this.state.tick - this.scoredAt;
    if (this.news.length > 0 || age >= this.stepsIn(SCORE_SECONDS)) this.countScores();
    const update: SessionUpdate = {
      status: this.status(),
      scene: this.world.frame(),
      events: this.news,
      moments: [],
      result: this.result,
    };
    this.news = [];
    this.result = null;
    return update;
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
    const input: PlayerInput = { held: this.held, pressed: this.pressed };
    const command = this.driver.update(input, this.robot, 1 / this.world.rate);
    this.advance({ [this.options.team]: command });
    this.played += 1;

    const events = this.referee.update(this.state);
    this.log.push(...events);
    this.news.push(...events);
    this.recording.record(this.state, events);

    const { seconds } = this.mode;
    if (seconds !== null && this.played >= this.stepsIn(seconds)) this.enter('settling');
  }

  /** The robots are off and penalties for play have stopped; the pieces may still fall. */
  private settle(): void {
    this.advance({});
    this.recording.record(this.state, []);
    const still = this.state.pieces.every((piece) => piece.speed < STILL);
    if (!still && this.steps < this.stepsIn(SETTLE_SECONDS)) return;
    this.enter('finished');
    this.countScores();
    this.result = this.createResult();
  }

  private advance(commands: Partial<Record<Team, RobotCommand>>): void {
    this.world.step(commands);
    this.state = this.world.observe();
  }

  private enter(phase: SessionPhase): void {
    this.phase = phase;
    this.steps = 0;
    if (phase === 'settling') this.world.switchOff();
  }

  private stepsIn(seconds: number): number {
    return Math.round(seconds * this.world.rate);
  }

  private get elapsed(): number {
    return this.played / this.world.rate;
  }

  private get robot(): RobotState {
    return this.state.robots.find((robot) => robot.team === this.options.team)!;
  }

  private countScores(): void {
    const scores: Scores = {};
    for (const { team } of this.world.setup.robots) {
      scores[team] = this.referee.score(this.state, team);
    }
    this.scores = scores;
    this.scoredAt = this.state.tick;
  }

  private status(): SessionStatus {
    const { seconds } = this.mode;
    const { team, velocity, current, toolPoint, gripClosed, rescueIn } = this.robot;
    return {
      phase: this.phase,
      countdown: this.phase === 'countdown' ? COUNTDOWN_SECONDS - this.steps / this.world.rate : 0,
      elapsed: this.elapsed,
      remaining: seconds === null ? null : seconds - this.elapsed,
      scores: this.scores,
      robot: {
        team,
        speed: length(velocity),
        current,
        toolPoint,
        gripClosed,
        carrying: this.referee.heldPieces(this.state, team).size,
        rescueIn,
        loose: this.referee.loosePieces(this.state, team).length,
      },
    };
  }

  private createResult(): MatchResult {
    const { modeId, robotId, level, team, seed, treeValue } = this.options;
    const score = this.scores[team]!;
    // The pieces were judged a moment after the end, but they count for the end.
    const items = score.items.map((item) => ({ ...item, time: this.elapsed }));
    return {
      modeId,
      robotId,
      level,
      team,
      seed,
      treeValue,
      seconds: this.elapsed,
      score: { ...score, items },
      log: this.log,
    };
  }
}
