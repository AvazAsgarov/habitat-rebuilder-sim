/** A drill trains one skill: it has one number that can get better, and one to three stars. */
import type { Action, Pace } from '../control/types';
import type { Better, Stars } from '../progress/types';
import type { RuleEvent } from '../rules/types';
import type { Vec2, Vec3 } from '../shared/math';
import type { WorldState } from '../sim/types';
import type { FloorRect, StartPose } from '../spec/field';
import type { SessionOptions } from './types';

/** The number a drill is about. */
export interface Measure {
  /** Two or three words, such as "Smallest room". */
  readonly label: string;
  readonly unit: 'mm' | 's';
  readonly better: Better;
}

/** The values that earn one, two and three stars, in the unit of the measure. */
export type StarTargets = readonly [one: number, two: number, three: number];

export type { Stars };

/** Every robot has its own stars, and at every robot speed. */
export interface Driven {
  readonly robotId: string;
  /** The fastest one that the player used. */
  readonly pace: Pace;
}

/** What a drill has to know so that a run can be compared with the best one while it goes on. */
export interface Ghost {
  /**
   * How much of the present step a robot in this place has behind it, in metres. `done` counts the
   * finished steps. Two runs that show the same number are equally far, whichever side they were
   * driven on.
   */
  wayDone(done: number, pose: StartPose): number;
}

export interface DrillDefinition {
  readonly measure: Measure;
  /** Comes from matches of the automatic driver, never from a guess. */
  targets(driven: Driven): StarTargets;
  /**
   * Set when every run that counts earns the first star, whatever its number. It says what such a run
   * is, in a few words.
   */
  readonly firstStar?: string;
  /**
   * The value is a time. The result carries the way the robot drove in these last seconds, and the
   * best run drives along next time: it is where it was when its own value was the present one.
   */
  readonly ghost?: Ghost;
  createJudge(options: SessionOptions): DrillJudge;
}

/** Watches the same world as the referee and decides about the drill. */
export interface DrillJudge {
  /** Call it after every physics step of play, with the penalties of this step. */
  update(state: WorldState, events: readonly RuleEvent[]): void;
  readonly status: DrillStatus;
  /** Null until the drill is over. The clock of the mode is only its latest end. */
  readonly outcome: DrillOutcome | null;
  /** The clock ran out or the player stopped: decides with what is there. */
  finish(state: WorldState): DrillOutcome;
}

export interface Instruction {
  /** What to do now, in one short sentence. */
  readonly task: string;
  /** What to press for it, one after the other. Then the sentence ends with a colon. */
  readonly keys?: readonly Action[];
}

/** What the display and the picture show while the drill runs. */
export interface DrillStatus extends Instruction {
  /** Steps done, out of how many. */
  readonly done: number;
  readonly of: number;
  /** The measure so far. Null before there is one, and after a run that does not count. */
  readonly value: number | null;
  readonly marks: readonly Mark[];
  /** Only in drills against a rival: how far it is with the same steps. */
  readonly rival?: { readonly done: number; readonly of: number };
}

/** Something the picture draws for a drill. */
export type Mark =
  /** Go here, or put it here. */
  | { readonly kind: 'goal'; readonly area: FloorRect }
  | {
      readonly kind: 'line';
      readonly from: Vec2;
      readonly to: Vec2;
      readonly label: 'start' | 'turn' | 'finish';
    }
  /** The room between a piece and the nearest wall or tree. */
  | {
      readonly kind: 'room';
      readonly from: Vec3;
      readonly to: Vec3;
      readonly mm: number;
      /** Closer than a student should risk. */
      readonly tight: boolean;
    };

export interface DrillOutcome {
  /** Null when the drill was not finished: a lost piece, a missed line, no time left. */
  readonly value: number | null;
  /** Why it ended, or what to do better next time, in one short sentence. */
  readonly because: string;
  /**
   * Match time in seconds when each step was done, for a run that counts and whose value is a time.
   * The value ends with the last step.
   */
  readonly steps?: readonly number[];
}

/** How many stars a value earns. */
export function starsFor(drill: DrillDefinition, driven: Driven, value: number | null): Stars {
  if (value === null) return 0;
  const sign = drill.measure.better === 'higher' ? 1 : -1;
  const reached = drill.targets(driven).filter((target) => sign * value >= sign * target);
  return reached.length as Stars;
}
