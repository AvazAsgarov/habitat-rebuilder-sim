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

/** Seconds after which something silent is taken off the desk. */
const DIES_AWAY = 0.4;

/**
 * Connects a voice to the desk only while it is heard. Most motors stand most of the time, and the
 * browser works nothing out that goes nowhere. But it never throws away a filter that has always gone
 * nowhere, so every voice begins connected.
 */
export class Plug {
  /** When it was heard last. NaN as long as it is off the desk. */
  private heardAt: number;

  constructor(
    private readonly end: AudioNode,
    private readonly out: AudioNode,
  ) {
    end.connect(out);
    this.heardAt = end.context.currentTime;
  }

  keep(now: number): void {
    if (Number.isNaN(this.heardAt)) this.end.connect(this.out);
    this.heardAt = now;
  }

  restSince(now: number): void {
    if (Number.isNaN(this.heardAt) || now - this.heardAt < DIES_AWAY) return;
    this.end.disconnect();
    this.heardAt = NaN;
  }
}

/** A knob that starts at a value, for a node that is just being made. */
export function gainNode(ctx: BaseAudioContext, value: number): GainNode {
  return new GainNode(ctx, { gain: value });
}
