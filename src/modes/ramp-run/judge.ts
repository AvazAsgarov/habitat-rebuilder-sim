/**
 * Times the run from the start line over the turn line to the finish line. The clock stops when the
 * robot is home and looks there: only then it could take the next piece.
 */
import { StateView } from '../../rules/state-view';
import type { RuleEvent } from '../../rules/types';
import { headingOf, length, type Vec2 } from '../../shared/math';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import { degrees } from '../../spec/units';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import { foulOf } from '../foul';
import { Hand } from '../hand';
import { outOfPlay } from '../out-of-play';
import { RestingPieces } from '../resting-pieces';
import type { SessionOptions } from '../types';
import { courseOf, crossing, rampRunSetup, type Course } from './course';
import * as words from './words';

/** Slower than this a robot stands, in m/s and rad/s. */
const STANDS = { speed: 0.05, rate: 0.2 } as const;
/** The hand points home when it is no farther off than this, in radians. */
const HAND_FIRST = degrees(45);
/** Whoever backs up faster than this has chosen to come home like that, in m/s. */
const BACKWARDS = 0.1;

export class RampRunJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly course: Course;
  /** How many pieces wait for this robot. */
  private readonly load: number;
  private readonly resting = new RestingPieces();
  private pieces: readonly PieceState[] = [];
  private readonly hand: Hand;
  /** Since when all pieces are in the hand, before the start. */
  private loadedAt: number | null = null;
  private isBeforeStart = true;
  /** The middle of the robot in the step before. */
  private before: Vec2 | null = null;
  private time = 0;
  private startedAt: number | null = null;
  private turnedAt: number | null = null;
  private stood = 0;
  private looksHome = false;
  /** The hand points home, or the robot comes home backwards. */
  private isComingHome = false;

  constructor(private readonly options: SessionOptions) {
    this.course = courseOf(options.team);
    this.load = rampRunSetup(options).pieces.length;
    this.hand = new Hand(options.team);
  }

  update(state: WorldState, events: readonly RuleEvent[]): void {
    const robot = state.robots.find(({ team }) => team === this.options.team)!;
    const here: Vec2 = [robot.position[0], robot.position[2]];
    const passed = state.time - this.time;
    const before = this.before ?? here;
    this.before = here;
    this.time = state.time;
    this.pieces = state.pieces;
    const held = this.look(state);
    this.isBeforeStart = here[1] > this.course.start.from[1];
    if (this.outcome) return;

    if (this.startedAt === null) {
      const isOnTheWay = this.loadedAt !== null && here[1] < before[1];
      const share = isOnTheWay ? crossing(this.course.start, before, here) : null;
      if (share !== null) this.startedAt = state.time - (1 - share) * passed;
    } else {
      if (isStanding(robot)) this.stood += passed;
      this.outcome = this.mistake(robot, events, held) ?? this.drive(robot, before, passed);
    }
    this.outcome ??= this.lyingPiece(state, held);
  }

  finish(): DrillOutcome {
    return (this.outcome ??= { value: null, because: words.UNFINISHED });
  }

  get status(): DrillStatus {
    const { loadedAt, startedAt, turnedAt, outcome } = this;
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
          ? 4
          : [loadedAt, startedAt, turnedAt].filter((at) => at !== null).length,
      of: 4,
      value: outcome ? outcome.value : startedAt === null ? null : this.time - startedAt,
      marks,
    };
  }

  private task(): string {
    if (this.turnedAt !== null) return this.isComingHome ? words.TASK.back : words.TASK.turnRound;
    if (this.startedAt !== null) return words.TASK.out;
    if (this.loadedAt === null) return this.load === 1 ? words.TASK.takeOne : words.TASK.takeAll;
    return this.isBeforeStart ? words.TASK.start : words.TASK.goBack;
  }

  /** The pieces in the hand. */
  private look(state: WorldState): ReadonlySet<number> {
    const held = this.hand.look(new StateView(state));
    if (this.startedAt === null) {
      this.loadedAt = held.length === state.pieces.length ? (this.loadedAt ?? state.time) : null;
    }
    return new Set(held.map(({ id }) => id));
  }

  /** What makes a run not count. */
  private mistake(
    robot: RobotState,
    events: readonly RuleEvent[],
    held: ReadonlySet<number>,
  ): DrillOutcome | null {
    const foul = foulOf(robot, events);
    if (foul) return { value: null, because: foul };
    const lost = this.pieces.find(({ id }) => !held.has(id));
    return lost ? { value: null, because: words.lost(lost) } : null;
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
      because: words.finished(out, back, this.stood),
      steps: [this.loadedAt!, this.startedAt!, this.turnedAt, end],
    };
  }

  private lyingPiece(state: WorldState, held: ReadonlySet<number>): DrillOutcome | null {
    this.resting.update(state, (id) => (held.has(id) ? 'held' : 'free'));
    for (const piece of state.pieces) {
      if (held.has(piece.id) || !this.resting.has(piece.id)) continue;
      const because = outOfPlay(piece, this.options.team);
      if (because) return { value: null, because };
    }
    return null;
  }
}

const isStanding = ({ velocity, yawRate }: RobotState): boolean =>
  length(velocity) < STANDS.speed && Math.abs(yawRate) < STANDS.rate;

/** 1 when the hand points straight home, -1 straight away from it. Home is where z grows, for both teams. */
const homeward = ({ rotation }: RobotState): number => -Math.sin(headingOf(rotation));
const looksHome = (robot: RobotState): boolean => homeward(robot) > Math.cos(HAND_FIRST);
const looksAway = (robot: RobotState): boolean => homeward(robot) < -Math.cos(HAND_FIRST);
