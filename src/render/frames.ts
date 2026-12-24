/**
 * Smooth motion on any screen. The physics sends its frames when it can, the screen draws at 60, 120
 * or 144 pictures a second. A play head runs through the frames at an even pace, just far enough
 * behind the newest one that it never has to wait, and never past it: no guess about the future.
 */
import type { SceneFrame } from '../sim/types';

/** Values per body: x y z and quaternion x y z w. */
const STRIDE = 7;
/** Farther than this from one frame to the next is a jump (a rescue, a restart), not a movement. */
const JUMP = 0.2;
/** A longer gap in milliseconds is a pause; it says nothing about the pace of the movement. */
const PAUSE = 100;
/** Smaller changes cannot be seen; without them nothing has to be drawn again. */
const STILL = 5e-6;
/** The play head gains this share, so that the delay after a hiccup goes away unnoticed. */
const GAIN = 0.004;
/** Above this delay in milliseconds it catches up faster, and above the second one it jumps. */
const LATE = 30;
const LOST = 150;
/** Frames kept: more than ever arrive between two pictures. */
const KEPT = 6;

interface Frame<Note> {
  /** Milliseconds on the clock of the match. */
  readonly at: number;
  readonly bodies: readonly Float32Array[];
  note: Note | undefined;
}

/** `Note` is something that is true at the moment of a frame and has to be shown with it. */
export class FrameBlender<Note = never> {
  private frames: Frame<Note>[] = [];
  private shown: Float32Array[] = [];
  private shownNote: Note | undefined;
  private head = 0;
  private arrived = 0;
  private clock: number | null = null;
  private lastNow = NaN;
  private fresh = false;

  /** Forgets everything; the next frame is shown as it is. */
  reset(): void {
    this.frames = [];
    this.shown = [];
    this.shownNote = undefined;
    this.lastNow = NaN;
  }

  /** Shows exactly this frame, for a scene that is worked out anew for every picture. */
  set(frame: SceneFrame, note?: Note): void {
    const bodies = [frame.pieces, ...frame.robots];
    if (this.shown.length === bodies.length && same(this.shown, bodies)) {
      for (const kept of this.frames) kept.note = note;
      this.shownNote = note;
      return;
    }
    this.reset();
    this.push(frame, 0, null, note);
  }

  get ready(): boolean {
    return this.shown.length > 0;
  }

  /**
   * Takes a frame that arrived at `atMs`; the arrays are copied. `clockMs` is the time in the match,
   * when it is known. It is more even than the arrival, which depends on two busy threads.
   */
  push(frame: SceneFrame, atMs: number, clockMs: number | null = null, note?: Note): void {
    const bodies = [frame.pieces, ...frame.robots].map((values) => values.slice());
    const last = this.frames[this.frames.length - 1];
    const passed =
      clockMs !== null && this.clock !== null && clockMs > this.clock
        ? clockMs - this.clock
        : atMs - this.arrived;
    this.arrived = atMs;
    this.clock = clockMs;
    if (!last || last.bodies.length !== bodies.length) {
      this.frames = [{ at: 0, bodies, note }];
      this.shownNote = note;
      this.shown = bodies.map((values) => values.slice());
      this.head = 0;
      this.fresh = true;
      return;
    }
    // On a fast screen two pictures can fall between two steps of the physics.
    if (same(last.bodies, bodies)) {
      last.note = note;
      return;
    }
    this.frames.push({ at: last.at + Math.min(Math.max(passed, 1), PAUSE), bodies, note });
    if (this.frames.length > KEPT) this.frames.shift();
  }

  /** Moves to the positions for `nowMs`. Returns false when nothing has changed since last time. */
  sample(nowMs: number): boolean {
    const { frames } = this;
    const newest = frames[frames.length - 1];
    if (!newest) return false;
    const passed = Number.isNaN(this.lastNow) ? 0 : Math.max(0, nowMs - this.lastNow);
    this.lastNow = nowMs;
    const delay = newest.at - this.head - passed;
    const pace = 1 + GAIN + Math.min(0.15, Math.max(0, delay - LATE) / 300);
    this.head = delay > LOST ? newest.at - LATE : Math.min(newest.at, this.head + passed * pace);

    let i = frames.length - 1;
    while (i > 0 && frames[i - 1]!.at >= this.head) i--;
    const to = frames[i]!;
    const from = frames[Math.max(0, i - 1)]!;
    const t = to === from ? 1 : Math.max(0, (this.head - from.at) / (to.at - from.at));
    const changed = this.show(from, to, t) || this.fresh;
    this.fresh = false;
    this.shownNote = (t < 0.5 ? from : to).note;
    return changed;
  }

  /** What was noted at the moment that is shown. */
  get note(): Note | undefined {
    return this.shownNote;
  }

  get pieces(): Float32Array {
    return this.shown[0] ?? EMPTY;
  }

  robot(index: number): Float32Array {
    return this.shown[index + 1] ?? EMPTY;
  }

  private show(from: Frame<Note>, to: Frame<Note>, t: number): boolean {
    const next = to.bodies.map((values, k) => blend(from.bodies[k]!, values, t));
    if (same(this.shown, next)) return false;
    this.shown = next;
    return true;
  }
}

function blend(from: Float32Array, to: Float32Array, t: number): Float32Array {
  const out = to.slice();
  if (t >= 1) return out;
  for (let o = 0; o < to.length; o += STRIDE) {
    if (
      Math.hypot(to[o]! - from[o]!, to[o + 1]! - from[o + 1]!, to[o + 2]! - from[o + 2]!) > JUMP
    ) {
      continue;
    }
    for (let i = o; i < o + 3; i++) out[i] = from[i]! + (to[i]! - from[i]!) * t;
    // Of the two ways to write a rotation take the one closer to the last.
    let dot = 0;
    for (let i = o + 3; i < o + STRIDE; i++) dot += from[i]! * to[i]!;
    const sign = dot < 0 ? -1 : 1;
    let length = 0;
    for (let i = o + 3; i < o + STRIDE; i++) {
      out[i] = from[i]! * sign + (to[i]! - from[i]! * sign) * t;
      length += out[i]! * out[i]!;
    }
    length = Math.sqrt(length) || 1;
    for (let i = o + 3; i < o + STRIDE; i++) out[i]! /= length;
  }
  return out;
}

const same = (a: readonly Float32Array[], b: readonly Float32Array[]): boolean =>
  a.every((values, k) => values.every((value, i) => Math.abs(value - b[k]![i]!) < STILL));

const EMPTY = new Float32Array(0);
