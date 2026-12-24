/** How far a timed run is behind the own best one while it goes on. */
import type { DrillStatus } from '../modes';
import { unpackTrack, type Run, type Track } from '../replay/track';
import type { Vec2 } from '../shared/math';

export interface RunToBeat {
  /** Its whole time. */
  readonly value: number;
  /** When it had done each step, in match time. */
  readonly steps: readonly number[];
  /** The way it drove. Without it, only the steps can be compared. */
  readonly track?: Track;
}

/** Often enough to follow, and slow enough to read. In seconds. */
const EVERY = 0.2;
/** A run that is not older than this has only just begun, in seconds. */
const FRESH = 1;
const SAMPLES_PER_SECOND = 50;
/** Places closer together than this are the same one, in metres. */
const SAME_PLACE = 0.01;

interface Sample {
  readonly time: number;
  readonly place: Vec2;
}

export class Race {
  private readonly samples: readonly Sample[];
  /** When the best run had done each step, by the clock of the drill. */
  private readonly steps: readonly number[];
  /** The time of this run when the gap was looked at last. */
  private seenAt = -Infinity;
  private seenDone = 0;
  private gap: number | null = null;

  constructor({ value, steps, track }: RunToBeat) {
    // The clock of a drill may start later than the match, for example at a line.
    const start = (steps.at(-1) ?? value) - value;
    this.steps = steps.map((time) => Math.max(0, time - start));
    const run = track ? unpackTrack(track) : null;
    this.samples = run ? samplesOf(run) : [];
  }

  /**
   * Seconds behind the best run, negative when this one is ahead. Null before the time runs and
   * after a mistake. `place` is where the robot is, counted like in the track.
   */
  update({ value, done }: DrillStatus, place: Vec2): number | null {
    if (value === null) return (this.gap = null);
    if (done === this.seenDone && value - this.seenAt < EVERY) return this.gap;
    // Who joins in the middle, after a change of speed, has not seen when the last step was done.
    const isStart = this.seenAt === -Infinity && value < FRESH;
    const isStep = this.seenAt === -Infinity ? isStart : done > this.seenDone;
    this.seenAt = value;
    this.seenDone = done;
    return (this.gap = this.look(value, done, isStep, place));
  }

  private look(value: number, done: number, isStep: boolean, place: Vec2): number | null {
    const last = this.steps[done - 1] ?? 0;
    const next = this.steps[done];
    if (next === undefined) return value - last;
    const there = this.timeAt(place, last, next, value);
    if (there !== null) return value - there;
    // The best run had done the next step by now, so this one has fallen back since the last one.
    const before = isStep ? value - last : this.gap;
    if (before === null) return value > next ? value - next : null;
    return Math.max(before, value - next);
  }

  /** When the best run was at this place, on its way from one step to the next. */
  private timeAt(place: Vec2, from: number, to: number, now: number): number | null {
    const way = this.samples.filter(({ time }) => time >= from && time <= to);
    if (way.length === 0) return null;
    const far = way.map((sample) => distance(sample.place, place));
    const nearest = Math.min(...far);
    // Where it stood or turned, it was for a while. The moment closest to now is the fair one.
    return way
      .filter((_, i) => far[i]! <= nearest + SAME_PLACE)
      .map(({ time }) => time)
      .reduce((best, time) => (Math.abs(time - now) < Math.abs(best - now) ? time : best));
  }
}

function samplesOf(run: Run): Sample[] {
  return Array.from({ length: Math.ceil(run.seconds * SAMPLES_PER_SECOND) + 1 }, (_, i) => {
    const time = Math.min(i / SAMPLES_PER_SECOND, run.seconds);
    const pose = run.poseAt(time);
    return { time, place: [pose[0]!, pose[2]!] };
  });
}

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
