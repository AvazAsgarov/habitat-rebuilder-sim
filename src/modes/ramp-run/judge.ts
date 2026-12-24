/** Times the run from the start line over the turn line to the finish line. */
import { heldBy } from '../../rules/hands';
import { LASTS_SECONDS } from '../../rules/limits';
import { StateView } from '../../rules/state-view';
import type { RuleEvent } from '../../rules/types';
import { length, type Vec2 } from '../../shared/math';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import { outOfPlay } from '../out-of-play';
import { RestingPieces } from '../resting-pieces';
import type { SessionOptions } from '../types';
import { courseOf, crossing, type Course } from './course';
import * as words from './words';

/** Slower than this a robot stands, in m/s and rad/s. */
const STANDS = { speed: 0.05, rate: 0.2 } as const;

export class RampRunJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly course: Course;
  private readonly resting = new RestingPieces();
  private pieces: readonly PieceState[] = [];
  /** When each piece was last in the hand. */
  private readonly heldAt = new Map<number, number>();
  /** Since when all pieces are in the hand, before the start. */
  private loadedAt: number | null = null;
  private isBeforeStart = true;
  /** The middle of the robot in the step before. */
  private before: Vec2 | null = null;
  private time = 0;
  private startedAt: number | null = null;
  private turnedAt: number | null = null;
  private stood = 0;

  constructor(private readonly options: SessionOptions) {
    this.course = courseOf(options.team);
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
      const share = this.loadedAt !== null ? this.crossedStart(before, here, 'out') : null;
      if (share !== null) this.startedAt = state.time - (1 - share) * passed;
    } else {
      if (isStanding(robot)) this.stood += passed;
      this.outcome = this.mistake(robot, events, held) ?? this.drive(before, here, passed);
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
    if (this.turnedAt !== null) return words.TASK.back;
    if (this.startedAt !== null) return words.TASK.out;
    if (this.loadedAt === null)
      return this.pieces.length === 1 ? words.TASK.takeOne : words.TASK.takeAll;
    return this.isBeforeStart ? words.TASK.start : words.TASK.goBack;
  }

  /** The pieces in the hand. A contact that is missing for a moment drops nothing. */
  private look(state: WorldState): ReadonlySet<number> {
    const { time, pieces } = state;
    for (const id of heldBy(new StateView(state), this.options.team)) this.heldAt.set(id, time);
    const isHeld = ({ id }: PieceState): boolean =>
      time - (this.heldAt.get(id) ?? -Infinity) < LASTS_SECONDS;
    if (this.startedAt === null) {
      this.loadedAt = pieces.every(isHeld) ? (this.loadedAt ?? time) : null;
    }
    return new Set(pieces.filter(isHeld).map(({ id }) => id));
  }

  /** What makes a run not count. */
  private mistake(
    robot: RobotState,
    events: readonly RuleEvent[],
    held: ReadonlySet<number>,
  ): DrillOutcome | null {
    const penalty = events.find(({ team }) => team === this.options.team);
    if (robot.rescueIn !== null) return { value: null, because: words.RESCUED };
    if (penalty) return { value: null, because: words.penalty(penalty.rule) };
    const lost = this.pieces.find(({ id }) => !held.has(id));
    return lost ? { value: null, because: words.lost(lost) } : null;
  }

  /** The turn and the finish. The time counts to the exact moment between two steps. */
  private drive(before: Vec2, here: Vec2, passed: number): DrillOutcome | null {
    const { start, turn } = this.course;
    if (this.turnedAt === null) {
      const share = crossing(turn, before, here);
      if (share !== null) this.turnedAt = this.time - (1 - share) * passed;
      if (before[1] <= start.from[1] && here[1] > start.from[1]) {
        return { value: null, because: words.CUT };
      }
      return null;
    }
    if (before[1] > start.from[1] || here[1] <= start.from[1]) return null;
    const share = this.crossedStart(before, here, 'back');
    if (share === null) return { value: null, because: words.MISSED_FINISH };
    const end = this.time - (1 - share) * passed;
    const [out, back] = [this.turnedAt - this.startedAt!, end - this.turnedAt];
    return {
      value: out + back,
      because: words.finished(out, back, this.stood),
      steps: [this.loadedAt!, this.startedAt!, this.turnedAt, end],
    };
  }

  /** Whether the robot has just crossed the line across the lane in this direction. */
  private crossedStart(before: Vec2, here: Vec2, way: 'out' | 'back'): number | null {
    const goesOut = here[1] < before[1];
    return goesOut === (way === 'out') ? crossing(this.course.start, before, here) : null;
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
