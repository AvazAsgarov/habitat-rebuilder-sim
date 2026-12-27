/** The mixing desk: everything comes together here, gets its hall, and never becomes too loud. */
import type { Volume } from '../../progress/types';
import { HALL_DB, ROBOTS_IN_HALL_DB, VOLUME_DB } from '../levels';
import { fromDb } from '../make/dsp';
import { gainNode } from './param';

/** From this level on, in dB, the desk turns itself down. */
const LIMIT = { threshold: -5, ratio: 20 } as const;
/**
 * A browser makes everything louder again behind this node, by a rule that it does not tell the page:
 * 0.6 of what the loudest sound loses. We want none of it.
 */
const MADE_UP = 0.6 * -LIMIT.threshold * (1 - 1 / LIMIT.ratio);
/** What gets through all the same is bent round, up to here and no further. */
const CEILING = 0.89;
const BENDS_AT = 0.6;
/** Seconds in which the sound goes away and comes back. Shorter would click. */
const FADE = 0.004;
/** Seconds after which robots without a new picture fall silent. */
const WAITS = 0.25;

export class Desk {
  readonly robots: GainNode;
  readonly knocks: GainNode;
  readonly signals: GainNode;
  /** What is sent here comes back from the walls. */
  readonly hall: GainNode;
  private readonly gate: GainNode;
  private readonly volume: GainNode;

  constructor(
    readonly ctx: BaseAudioContext,
    volume: Volume,
  ) {
    this.gate = gainNode(ctx, 1);
    this.robots = gainNode(ctx, 0);
    this.knocks = gainNode(ctx, 1);
    this.signals = gainNode(ctx, 1);
    this.hall = gainNode(ctx, fromDb(HALL_DB));
    for (const part of [this.robots, this.knocks, this.signals]) part.connect(this.gate);
    for (const part of [this.knocks, this.signals]) part.connect(this.hall);
    // What goes on all the time would fill the hall like fog.
    this.robots.connect(gainNode(ctx, fromDb(ROBOTS_IN_HALL_DB))).connect(this.hall);

    const limiter = new DynamicsCompressorNode(ctx, {
      ...LIMIT,
      knee: 0,
      attack: 0.002,
      release: 0.16,
    });
    const bent = new WaveShaperNode(ctx, { curve: bend() });
    this.volume = gainNode(ctx, volume === 0 ? 0 : fromDb(VOLUME_DB[volume]));
    this.gate
      .connect(limiter)
      .connect(gainNode(ctx, fromDb(-MADE_UP)))
      .connect(bent)
      .connect(this.volume)
      .connect(ctx.destination);
  }

  /** The walls of the hall are ready. */
  setHall(buffer: AudioBuffer): void {
    const walls = new ConvolverNode(this.ctx, { buffer });
    this.hall.connect(walls).connect(this.gate);
  }

  setVolume(volume: Volume): void {
    if (volume === 0) return;
    this.volume.gain.setTargetAtTime(fromDb(VOLUME_DB[volume]), this.ctx.currentTime, FADE);
  }

  /** Lets everything through, or nothing. */
  open(isOpen: boolean): void {
    this.gate.gain.setTargetAtTime(isOpen ? 1 : 0, this.ctx.currentTime, FADE);
  }

  /**
   * The robots may be heard until shortly after the last picture. The clock of the loudspeaker takes
   * care of it, so they fall silent even when the page hangs.
   */
  keepRobots(): void {
    const { gain } = this.robots;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(1, now, FADE);
    gain.setTargetAtTime(0, now + WAITS, 0.03);
  }

  hushRobots(): void {
    const { gain } = this.robots;
    gain.cancelScheduledValues(this.ctx.currentTime);
    gain.setTargetAtTime(0, this.ctx.currentTime, FADE);
  }
}

/** Straight for all usual levels, then rounder and rounder up to the ceiling. */
function bend(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  const room = CEILING - BENDS_AT;
  for (let i = 0; i < curve.length; i++) {
    const x = (2 * i) / (curve.length - 1) - 1;
    const size = Math.abs(x);
    const bent = size < BENDS_AT ? size : BENDS_AT + room * Math.tanh((size - BENDS_AT) / room);
    curve[i] = Math.sign(x) * bent;
  }
  return curve;
}
