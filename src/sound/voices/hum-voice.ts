/**
 * A servo that stands and pushes against something. Its shaft gives way a little and is pushed back,
 * again and again, and that is a hum. No gear turns, so no tone sings.
 */
import { HUM_DB } from '../levels';
import { fromDb } from '../make/dsp';
import { gainNode, Knob, Plug } from './param';

/** Pushes a second. A control hub tells its servos 50 times a second where they should be. */
const PUSHES = 50;
/** Hz. The box of the servo and the claw let these tones through best. */
const BOX = { type: 'bandpass', frequency: 420, Q: 0.7 } as const;
/** What the pushes have left after it, so that the level means what it says. */
const WHOLE = 1.5;
/** Seconds in which it comes and goes. */
const SWELLS = 0.06;

export class HumVoice {
  private readonly source: OscillatorNode;
  private readonly speed: Knob;
  private readonly level: Knob;
  private readonly plug: Plug;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.source = new OscillatorNode(ctx, { type: 'sawtooth', frequency: PUSHES });
    const level = gainNode(ctx, 0);
    this.source
      .connect(new BiquadFilterNode(ctx, BOX))
      .connect(gainNode(ctx, WHOLE))
      .connect(level);
    this.source.start();
    this.speed = new Knob(this.source.frequency);
    this.level = new Knob(level.gain, SWELLS);
    this.plug = new Plug(level, out);
  }

  set(isHolding: boolean, pitch: number, now: number): void {
    this.level.turn(isHolding ? fromDb(HUM_DB) : 0, now);
    if (!isHolding) return this.plug.restSince(now);
    this.plug.keep(now);
    this.speed.turn(PUSHES * pitch, now);
  }

  stop(): void {
    this.source.stop();
  }
}
