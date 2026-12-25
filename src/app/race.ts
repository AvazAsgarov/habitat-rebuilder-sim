/** How far a timed run is behind the own best one while it goes on. */
import type { DrillStatus } from '../modes';
import type { Ghost } from '../modes/drill';
import { unpackTrack, type Run, type Track } from '../replay/track';
import { headingOf } from '../shared/math';
import type { StartPose } from '../spec/field';

export interface RunToBeat {
  /** Its whole time. */
  readonly value: number;
  /** When it had done each step, in match time. */
  readonly steps: readonly number[];
  /** The way it drove. Without it, only the steps can be compared. */
  readonly track?: Track;
}

/** Where the robot is, as in a frame or a track: place and rotation of its first part, then the rest. */
export type Frame = ArrayLike<number>;

/** Often enough to follow, and slow enough to read. In seconds. */
const EVERY = 0.2;
const SAMPLES_PER_SECOND = 50;
/** Two robots are equally far when their ways differ by less than this, in metres. */
const EQUAL = 0.03;

interface Sample {
  readonly time: number;
  /** The way of the present step that it had behind it. It never gets less, even in a detour. */
  readonly way: number;
}

export class Race {
  private readonly samples: readonly Sample[];
  /** When the best run had done each step, by the clock of the drill. */
  private readonly steps: readonly number[];
  /** The time of this run when the gap was looked at last. */
  private seenAt = -Infinity;
  private seenDone = 0;
  private gap: number | null = null;
  /** The way of the present step so far. */
  private way = -Infinity;

  constructor(
    { value, steps, track }: RunToBeat,
    private readonly ghost?: Ghost,
  ) {
    // The clock of a drill may start later than the match, for example at a line.
    const start = (steps.at(-1) ?? value) - value;
    this.steps = steps.map((time) => Math.max(0, time - start));
    const run = track ? unpackTrack(track) : null;
    this.samples = run && ghost ? this.samplesOf(run, ghost) : [];
  }

  /**
   * Seconds behind the best run, negative when this one is ahead. Null before there is anything to
   * compare, and after a mistake.
   */
  update({ value, done }: DrillStatus, robot: Frame): number | null {
    if (value === null) return (this.gap = null);
    if (done === this.seenDone && value - this.seenAt < EVERY) return this.gap;
    // Who joins in the middle, after a change of speed, has not seen when the last step was done.
    const isStep = this.seenAt !== -Infinity && done > this.seenDone;
    if (done !== this.seenDone) this.way = -Infinity;
    this.seenAt = value;
    this.seenDone = done;
    if (this.ghost) this.way = Math.max(this.way, this.ghost.wayDone(done, poseOf(robot)));
    return (this.gap = this.look(value, done, isStep));
  }

  private look(value: number, done: number, isStep: boolean): number | null {
    const last = this.steps[done - 1] ?? 0;
    const next = this.steps[done];
    if (next === undefined) return value - last;
    const before = isStep ? value - last : this.gap;
    const there = this.timeAt(this.way, last, next, value - (before ?? 0));
    if (there !== null) return value - there;
    // The best run had done the next step by now, so this one has fallen back since the last one.
    if (before === null) return value > next ? value - next : null;
    return Math.max(before, value - next);
  }

  /** When the best run was as far as this, on its way from one step to the next. */
  private timeAt(way: number, from: number, to: number, expected: number): number | null {
    const step = this.samples.filter(({ time }) => time >= from && time < to);
    if (step.length === 0) return null;
    const off = step.map((sample) => Math.abs(sample.way - way));
    const least = Math.min(...off);
    // Where it stood, it was for a while. The moment that changes the gap least is the fair one.
    return step
      .filter((_, i) => off[i]! <= least + EQUAL)
      .map(({ time }) => time)
      .reduce((best, time) =>
        Math.abs(time - expected) < Math.abs(best - expected) ? time : best,
      );
  }

  private samplesOf(run: Run, ghost: Ghost): Sample[] {
    let [step, way] = [0, -Infinity];
    return Array.from({ length: Math.ceil(run.seconds * SAMPLES_PER_SECOND) + 1 }, (_, i) => {
      const time = Math.min(i / SAMPLES_PER_SECOND, run.seconds);
      const done = this.steps.filter((at) => at <= time).length;
      if (done !== step) [step, way] = [done, -Infinity];
      way = Math.max(way, ghost.wayDone(done, poseOf(run.poseAt(time))));
      return { time, way };
    });
  }
}

const poseOf = (frame: Frame): StartPose => ({
  x: frame[0]!,
  z: frame[2]!,
  heading: headingOf([frame[3]!, frame[4]!, frame[5]!, frame[6]!]),
});
