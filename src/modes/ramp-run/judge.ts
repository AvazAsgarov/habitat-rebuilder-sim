/**
 * Times the run from the start line over the turn line to the finish line. The clock stops when the
 * robot is home and looks there: only then it could take the next piece.
 */
import { StateView } from '../../rules/state-view';
import type { RuleEvent } from '../../rules/types';
import { headingOf, length, type Vec2 } from '../../shared/math';
import { robotOf } from '../../sim/robot-of';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import { BUMPER } from '../../spec/field';
import { degrees } from '../../spec/units';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import { foulOf } from '../foul';
import { Hand } from '../hand';
import { isStanding } from '../standing';
import type { SessionOptions } from '../types';
import { courseOf, crossing, type Course } from './course';
import * as words from './words';

/** The hand points home when it is no farther off than this, in radians. */
const HAND_FIRST = degrees(45);
/** Whoever backs up faster than this has chosen to come home like that, in m/s. */
const BACKWARDS = 0.1;
/** With its middle so far behind that of the bumper, in metres, a robot has left it. */
const LEFT_BUMPER = 0.25;
/** Without the slow key a robot is slower than this only for a moment, in m/s. */
const CREEPS = 0.7;

export class RampRunJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly course: Course;
  private readonly hand: Hand;
  private isBeforeStart = true;
  /** The middle of the robot in the step before. */
  private before: Vec2 | null = null;
  private time = 0;
  private startedAt: number | null = null;
  private turnedAt: number | null = null;
  private stood = 0;
  private crept = 0;
  private looksHome = false;
  /** The hand points home, or the robot comes home backwards. */
  private isComingHome = false;

  constructor(private readonly options: SessionOptions) {
    this.course = courseOf(options.team);
    this.hand = new Hand(options.team);
  }

  update(state: WorldState, events: readonly RuleEvent[]): void {
    const robot = robotOf(state, this.options.team);
    const here: Vec2 = [robot.position[0], robot.position[2]];
    const passed = state.time - this.time;
    const before = this.before ?? here;
    this.before = here;
    this.time = state.time;
    const lost = this.lostPiece(state);
    this.isBeforeStart = here[1] > this.course.start.from[1];
    if (this.outcome) return;

    this.outcome = mistake(robot, events, lost);
    if (this.outcome) return;
    if (this.startedAt === null) {
      const share = here[1] < before[1] ? crossing(this.course.start, before, here) : null;
      if (share !== null) this.startedAt = state.time - (1 - share) * passed;
    } else {
      if (isStanding(robot)) this.stood += passed;
      else if (this.creeps(robot)) this.crept += passed;
      this.outcome = this.drive(robot, before, passed);
    }
  }

  finish(): DrillOutcome {
    return (this.outcome ??= { value: null, because: words.UNFINISHED });
  }

  get status(): DrillStatus {
    const { startedAt, turnedAt, outcome } = this;
    const { start, turn } = this.course;
    const marks: Mark[] =
      startedAt === null
        ? [
            { kind: 'line', ...start, label: 'start' },
            { kind: 'line', ...turn, label: 'turn' },
          ]
        : turnedAt === null
          ? [{ kind: 'line', ...turn, label: 'turn' }]
          : [{ kind: 'line', ...start, label: 'finish' }];
    return {
      task: outcome?.because ?? this.task(),
      done:
        outcome && outcome.value !== null
          ? 3
          : [startedAt, turnedAt].filter((at) => at !== null).length,
      of: 3,
      value: outcome ? outcome.value : startedAt === null ? null : this.time - startedAt,
      marks,
    };
  }

  private task(): string {
    if (this.turnedAt !== null) return this.isComingHome ? words.TASK.back : words.TASK.turnRound;
    if (this.startedAt !== null) return words.TASK.out;
    return this.isBeforeStart ? words.TASK.start : words.TASK.goBack;
  }

  /** The hand was full at the start, so every piece of this drill belongs into it. */
  private lostPiece(state: WorldState): PieceState | undefined {
    const held = this.hand.look(new StateView(state));
    return state.pieces.find((piece) => !held.includes(piece));
  }

  /** Slow, although the wheels that climbed first are already over. */
  private creeps({ position, velocity }: RobotState): boolean {
    const behind = (position[2] - BUMPER.centerZ) * (this.turnedAt === null ? -1 : 1);
    return behind > 0 && behind < LEFT_BUMPER && length(velocity) < CREEPS;
  }

  /** The turn and the finish. The time counts to the exact moment between two steps. */
  private drive(robot: RobotState, before: Vec2, passed: number): DrillOutcome | null {
    const { start, turn } = this.course;
    const here: Vec2 = [robot.position[0], robot.position[2]];
    const wasHome = before[1] > start.from[1];
    const isHome = here[1] > start.from[1];
    this.looksHome = looksHome(robot);
    if (this.turnedAt === null) {
      if (isHome && !wasHome) return { value: null, because: words.CUT };
      // Whoever gets past the line beside its end has driven far enough, too.
      const [from, to] = [before[1] - turn.from[1], here[1] - turn.from[1]];
      if (from > 0 && to <= 0) this.turnedAt = this.time + (to / (from - to)) * passed;
      return null;
    }
    // At home, whoever came backwards still has to turn round. That is what ends the run.
    const isBackingUp = here[1] > turn.from[1] || robot.velocity[2] > BACKWARDS;
    this.isComingHome = this.looksHome || (!isHome && looksAway(robot) && isBackingUp);
    if (!isHome) return null;
    const share = wasHome ? 1 : crossing(start, before, here);
    if (share === null) return { value: null, because: words.MISSED_FINISH };
    if (!this.looksHome) return null;
    const end = this.time - (1 - share) * passed;
    const [out, back] = [this.turnedAt - this.startedAt!, end - this.turnedAt];
    return {
      value: out + back,
      because: words.finished(out, back, this.stood, this.crept),
      steps: [this.startedAt!, this.turnedAt, end],
    };
  }
}

/** What makes a run not count, also before the start line: the next one begins right there again. */
function mistake(
  robot: RobotState,
  events: readonly RuleEvent[],
  lost: PieceState | undefined,
): DrillOutcome | null {
  const because = foulOf(robot, events) ?? (lost && words.lost(lost));
  return because ? { value: null, because } : null;
}

/** 1 when the hand points straight home, -1 straight away from it. Home is where z grows, for both teams. */
const homeward = ({ rotation }: RobotState): number => -Math.sin(headingOf(rotation));
const looksHome = (robot: RobotState): boolean => homeward(robot) > Math.cos(HAND_FIRST);
const looksAway = (robot: RobotState): boolean => homeward(robot) < -Math.cos(HAND_FIRST);
