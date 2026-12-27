import type { SceneFrame, World } from '../sim/types';
import { blend, blendDents } from './blend';

const SAMPLES_PER_SECOND = 60;
const SEGMENT_SECONDS = 5;
const SAMPLES_PER_SEGMENT = SAMPLES_PER_SECOND * SEGMENT_SECONDS;
/** Forgives rounding when a time in seconds is counted in steps. */
const SMALL = 1e-6;

/** Some seconds of the recording. Practice without a clock forgets them one by one. */
interface Segment<Note> {
  readonly ticks: Uint32Array;
  /** The numbers of all its pictures, one after the other. */
  readonly numbers: Float32Array;
  /** The dents of each picture. They change seldom, so pictures share what is the same. */
  readonly dents: (Float32Array | undefined)[];
  readonly notes: Note[];
}

/** What was recorded at one moment. */
export interface Look<Note> {
  /** Seconds since the start: the time that was asked for, or the nearest end of the recording. */
  readonly time: number;
  readonly scene: SceneFrame;
  /** The last note at or before this time, and when it was written. */
  readonly note: Note;
  readonly noted: number;
}

/**
 * Records the pictures of one match: 60 in a second, and one for every step that decides something.
 * A `Note` is all else that has to be shown with a picture, such as the clock and the points.
 */
export class Recorder<Note> {
  private readonly segments: Segment<Note>[] = [];
  private readonly ticksPerSample: number;
  /** Written again for every sample, to avoid garbage. */
  private readonly scratch: SceneFrame;
  private readonly frameSize: number;

  constructor(
    private readonly world: World,
    private readonly keepSeconds: number,
  ) {
    this.ticksPerSample = Math.round(world.rate / SAMPLES_PER_SECOND);
    this.scratch = world.frame();
    this.frameSize = arraysOf(this.scratch).reduce((sum, array) => sum + array.length, 0);
  }

  /**
   * Call it once for the first state and then after every physics step. A step that `decides`
   * something is always kept: a replay stops exactly there.
   */
  record(tick: number, note: () => Note, decides = false): void {
    if (tick % this.ticksPerSample !== 0 && !decides) return;
    let segment = this.segments.at(-1);
    if (!segment || segment.notes.length === SAMPLES_PER_SEGMENT) segment = this.begin(tick);
    const sample = segment.notes.length;
    let at = sample * this.frameSize;
    for (const array of arraysOf(this.world.frame(this.scratch))) {
      segment.numbers.set(array, at);
      at += array.length;
    }
    const before = segment.dents.at(-1);
    const { dents } = this.scratch;
    segment.dents.push(isSame(before, dents) ? before : dents?.slice());
    segment.ticks[sample] = tick;
    segment.notes.push(note());
  }

  /** First and last recorded moment, in seconds. */
  get start(): number {
    return (this.segments[0]?.ticks[0] ?? 0) / this.world.rate;
  }

  get end(): number {
    const last = this.segments.at(-1);
    return last ? last.ticks[last.notes.length - 1]! / this.world.rate : 0;
  }

  /** What there was to see at a time, blended between two samples. Null without a recording. */
  lookAt(time: number): Look<Note> | null {
    const shown = Math.min(Math.max(time, this.start), this.end);
    const tick = shown * this.world.rate + SMALL;
    const later = this.segments.findIndex(({ ticks }) => ticks[0]! > tick);
    const index = later < 0 ? this.segments.length - 1 : later - 1;
    const segment = this.segments[index];
    if (!segment) return null;
    const sample = lastUpTo(segment, tick);
    const from = segment.ticks[sample]!;
    const isLast = sample === segment.notes.length - 1;
    const [next, nextSample] = isLast ? [this.segments[index + 1], 0] : [segment, sample + 1];
    const share = next ? (tick - from) / (next.ticks[nextSample]! - from) : 0;
    const isExact = !next || tick - from < 2 * SMALL;
    const numbers = isExact
      ? this.numbersOf(segment, sample).slice()
      : blend(this.numbersOf(segment, sample), this.numbersOf(next, nextSample), share);
    const pressed = segment.dents[sample];
    const dents = isExact ? pressed?.slice() : blendDents(pressed, next.dents[nextSample], share);
    const scene = { ...this.sceneOf(numbers), ...(dents && { dents }) };
    return {
      ...{ time: shown, scene },
      ...{ note: segment.notes[sample]!, noted: from / this.world.rate },
    };
  }

  /** Forgets everything after a time. */
  cut(time: number): void {
    const tick = time * this.world.rate + SMALL;
    while (this.segments.length > 0 && this.segments.at(-1)!.ticks[0]! > tick) this.segments.pop();
    const last = this.segments.at(-1);
    if (last) last.notes.length = last.dents.length = lastUpTo(last, tick) + 1;
  }

  private numbersOf({ numbers }: Segment<Note>, sample: number): Float32Array {
    return numbers.subarray(sample * this.frameSize, (sample + 1) * this.frameSize);
  }

  private sceneOf(numbers: Float32Array): SceneFrame {
    let at = 0;
    const take = (like: Float32Array): Float32Array => numbers.slice(at, (at += like.length));
    return { pieces: take(this.scratch.pieces), robots: this.scratch.robots.map(take) };
  }

  private begin(tick: number): Segment<Note> {
    const segment: Segment<Note> = {
      ticks: new Uint32Array(SAMPLES_PER_SEGMENT),
      numbers: new Float32Array(SAMPLES_PER_SEGMENT * this.frameSize),
      dents: [],
      notes: [],
    };
    this.segments.push(segment);
    const oldest = tick - this.keepSeconds * this.world.rate;
    while (this.segments[1] && this.segments[1].ticks[0]! <= oldest) this.segments.shift();
    return segment;
  }
}

/** The last sample at or before a tick; the first one if there is none. */
function lastUpTo<Note>({ ticks, notes }: Segment<Note>, tick: number): number {
  let [low, high] = [0, notes.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (ticks[middle]! <= tick) low = middle;
    else high = middle - 1;
  }
  return low;
}

const isSame = (a: Float32Array | undefined, b: Float32Array | undefined): boolean =>
  a && b ? a.every((value, i) => value === b[i]) : a === b;

const arraysOf = (frame: SceneFrame): Float32Array[] => [frame.pieces, ...frame.robots];
