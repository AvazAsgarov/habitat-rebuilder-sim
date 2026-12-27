/** A drill trains one skill: it has one number that can get better, and one to three stars. */
import type { Action, Pace } from '../control/types';
import type { Better, Stars } from '../progress/types';
import type { RuleEvent } from '../rules/types';
import type { Vec2, Vec3 } from '../shared/math';
import type { WorldState } from '../sim/types';
import type { FloorRect, StartPose } from '../spec/field';
import type { TreeValue } from '../spec/rules';
import type { Moment, Scores, SessionOptions } from './types';

/** The number a drill is about. */
export interface Measure {
  /** Two or three words, such as "Smallest room". */
  readonly label: string;
  /** Where to look for it, when the label alone does not say so. For whoever has no best run yet. */
  readonly place?: string;
  readonly unit: 'mm' | 's' | 'points';
  readonly better: Better;
}

/**
 * The values that earn one, two and three stars, in the unit of the measure. NaN stands for a star that
 * nobody can earn yet, because the drill was not measured with this robot.
 */
export type StarTargets = readonly [one: number, two: number, three: number];

export type { Stars };

/** Every robot has its own stars, and at every robot speed. */
export interface Driven {
  readonly robotId: string;
  /** The fastest one that the player used. */
  readonly pace: Pace;
  /** All that the player used. Missing for a run at one speed. */
  readonly paces?: readonly Pace[];
  /** Only a drill with situations asks for these two. */
  readonly seed?: number;
  readonly treeValue?: TreeValue;
}

/** One of the starts that a drill can have. */
export interface SituationName {
  readonly id: string;
  /** A few words, such as "Four loose pieces". */
  readonly title: string;
}

/** What a player should know after the run: which decision was the best, and why. */
export interface Explanation {
  /** In one sentence. */
  readonly why: string;
  /** What each choice brings with this robot at this speed, the best one first. */
  readonly choices: readonly { readonly title: string; readonly points: number }[];
}

/** A drill that is about deciding puts the player into another situation each time. */
export interface Situations {
  /** In the order that helps most. */
  readonly prepared: readonly (SituationName & { readonly seed: number })[];
  /** The situation of a seed. All seeds other than the prepared ones give a new one. */
  of(seed: number): SituationName;
  explain(driven: Driven): Explanation;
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
  readonly situations?: Situations;
  /** `start` and `scores`: the world before the first step, and what it is worth. */
  createJudge(options: SessionOptions, start: WorldState, scores: Scores): DrillJudge;
}

/** Watches the same world as the referee and decides about the drill. */
export interface DrillJudge {
  /** Call it after every physics step of play, with the penalties of this step and the scores. */
  update(state: WorldState, events: readonly RuleEvent[], scores: Scores): void;
  readonly status: DrillStatus;
  /**
   * Only for a drill that counts in another way than a match: gets what is new since the last call,
   * and returns what is worth a sign and a sound here.
   */
  tell?(moments: readonly Moment[]): readonly Moment[];
  /** Null until the drill is over. The clock of the mode is only its latest end. */
  readonly outcome: DrillOutcome | null;
  /** The clock ran out or the player stopped: decides with what is there. */
  finish(state: WorldState): DrillOutcome;
  /**
   * Only where points decide: they count, as in a match, when everything has come to rest. This
   * outcome takes the place of the one from the end of play.
   */
  settle?(state: WorldState, scores: Scores): DrillOutcome;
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
    }
  /** What this place costs now, or what one more piece would earn here. */
  | {
      readonly kind: 'stake';
      readonly at: Vec3;
      readonly points: number;
      /** A robot carries this piece. */
      readonly inHand?: boolean;
    };

export interface DrillOutcome {
  /** Null when the drill was not finished: a lost piece, a missed line, no time left. */
  readonly value: number | null;
  /** Why it ended, or what to do better next time, in one short sentence. */
  readonly because: string;
  /** It earns no more stars than these, whatever its value is. */
  readonly mostStars?: Stars;
  /**
   * Match time in seconds when each step was done, for a run that counts and whose value is a time.
   * The value ends with the last step.
   */
  readonly steps?: readonly number[];
}

/**
 * What earns the stars of this run. Whoever has changed the speed on the way gets each star only for
 * the hardest value of all speeds used, or pressing a key could make a star easier.
 */
export function targetsOfRun(drill: DrillDefinition, driven: Driven): StarTargets {
  const { pace, paces = [pace] } = driven;
  const all = paces.map((one) => drill.targets({ ...driven, pace: one }));
  const hardest = drill.measure.better === 'higher' ? Math.max : Math.min;
  const targetOf = (star: 0 | 1 | 2): number => hardest(...all.map((targets) => targets[star]));
  return [targetOf(0), targetOf(1), targetOf(2)];
}

/** How many stars a value earns. */
export function starsFor(drill: DrillDefinition, driven: Driven, value: number | null): Stars {
  if (value === null) return 0;
  const sign = drill.measure.better === 'higher' ? 1 : -1;
  const reached = targetsOfRun(drill, driven).filter((target) => sign * value >= sign * target);
  return reached.length as Stars;
}
