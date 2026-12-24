import { clamp } from '../shared/math';
import type { RuleEvent } from '../rules/types';
import type { SavedWorld, SceneFrame, World, WorldState } from '../sim/types';

const SAMPLES_PER_SECOND = 60;
/**
 * Every segment starts with a saved state of the physics. That is not enough to play on from there:
 * what the referee remembers, such as a hit that has been counted, and what the drivers were doing
 * are not in it.
 */
const SEGMENT_SECONDS = 5;
const SAMPLES_PER_SEGMENT = SAMPLES_PER_SECOND * SEGMENT_SECONDS;
/** Longer than any match. Practice without a clock forgets what is older. */
const KEEP_SECONDS = 300;

interface Segment {
  readonly startTick: number;
  readonly saved: SavedWorld;
  /** The numbers of all its frames, one after the other. */
  readonly numbers: Float32Array;
  count: number;
}

/** Records positions, events and saved states of one match. */
export class Recorder {
  readonly events: RuleEvent[] = [];
  private readonly segments: Segment[] = [];
  private readonly ticksPerSample: number;
  /** Written again for every sample, to avoid garbage. */
  private readonly scratch: SceneFrame;
  private readonly frameSize: number;

  constructor(
    private readonly world: World,
    private readonly keepSeconds = KEEP_SECONDS,
  ) {
    this.ticksPerSample = Math.round(world.rate / SAMPLES_PER_SECOND);
    this.scratch = world.frame();
    this.frameSize = arraysOf(this.scratch).reduce((sum, array) => sum + array.length, 0);
  }

  /** Call once for the first state and then after every physics step. */
  record(state: WorldState, events: readonly RuleEvent[]): void {
    this.events.push(...events);
    if (state.tick % this.ticksPerSample !== 0) return;
    let segment = this.segments.at(-1);
    if (!segment || segment.count === SAMPLES_PER_SEGMENT) segment = this.begin(state.tick);
    let at = segment.count * this.frameSize;
    for (const array of arraysOf(this.world.frame(this.scratch))) {
      segment.numbers.set(array, at);
      at += array.length;
    }
    segment.count += 1;
  }

  /** First and last recorded moment, in seconds. */
  get start(): number {
    return (this.segments[0]?.startTick ?? 0) / this.world.rate;
  }

  get end(): number {
    const last = this.segments.at(-1);
    if (!last) return 0;
    return (last.startTick + (last.count - 1) * this.ticksPerSample) / this.world.rate;
  }

  /** The positions at a time, or at the nearest end of the recording. */
  frameAt(time: number): SceneFrame | null {
    const segment = this.segmentAt(time);
    if (!segment) return null;
    const ticks = Math.round(time * this.world.rate) - segment.startTick;
    const sample = clamp(Math.floor(ticks / this.ticksPerSample), 0, segment.count - 1);
    let at = sample * this.frameSize;
    const take = (like: Float32Array): Float32Array =>
      segment.numbers.slice(at, (at += like.length));
    return { pieces: take(this.scratch.pieces), robots: this.scratch.robots.map(take) };
  }

  /** The last saved state of the physics before a time. It belongs to the recorder: do not release it. */
  savedBefore(time: number): SavedWorld | null {
    return this.segmentAt(time)?.saved ?? null;
  }

  dispose(): void {
    for (const segment of this.segments.splice(0)) segment.saved.release();
  }

  private begin(startTick: number): Segment {
    const segment: Segment = {
      startTick,
      saved: this.world.save(),
      numbers: new Float32Array(SAMPLES_PER_SEGMENT * this.frameSize),
      count: 0,
    };
    this.segments.push(segment);
    while ((this.segments.length - 1) * SEGMENT_SECONDS > this.keepSeconds) {
      this.segments.shift()!.saved.release();
    }
    return segment;
  }

  private segmentAt(time: number): Segment | undefined {
    const tick = Math.round(time * this.world.rate);
    const later = this.segments.findIndex((segment) => segment.startTick > tick);
    return this.segments.at(later < 0 ? -1 : Math.max(0, later - 1));
  }
}

const arraysOf = (frame: SceneFrame): Float32Array[] => [frame.pieces, ...frame.robots];
