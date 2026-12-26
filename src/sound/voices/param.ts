/** Changes a knob without a click, and only when the ear would notice. */

/** Seconds in which a knob goes most of the way. Pictures come every 0.017 s. */
const GLIDE = 0.022;
/** A change by less than this share is not worth the work. */
const SAME = 0.004;

export class Knob {
  private last = NaN;

  constructor(
    private readonly param: AudioParam,
    private readonly glide = GLIDE,
  ) {}

  turn(value: number, now: number): void {
    // The browser throws at a number that is none, and a sound is not worth that.
    if (!Number.isFinite(value)) return;
    if (Math.abs(value - this.last) <= SAME * Math.abs(this.last)) return;
    this.last = value;
    this.param.setTargetAtTime(value, now, this.glide);
  }
}

/** A knob that starts at a value, for a node that is just being made. */
export function gainNode(ctx: BaseAudioContext, value: number): GainNode {
  return new GainNode(ctx, { gain: value });
}
