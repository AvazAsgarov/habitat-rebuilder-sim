/** One motor with its gears, as long as the robot lives. */
import { createRandom, type Random } from '../../shared/random';
import type { GearTrain, Mesh } from '../gears';
import type { Kit } from '../kit';
import { motorBrightness, motorDb } from '../levels';
import { fromDb } from '../make/dsp';
import { gainNode, Knob } from './param';

/** How strong the tone of a pair of gears is, and the tones at 2, 3, 4 ... times its pitch. */
const HARMONICS = [1, 0.52, 0.34, 0.2, 0.12, 0.07] as const;
/** Tones beside each of them: one for every turn that is not round, and one for the three planets. */
const BESIDE = [
  [1, 0.32],
  [2, 0.12],
  [3, 0.42],
] as const;
/** The left and the right motor of a robot are twins, not the same: that keeps them two for the ear. */
const PAIR = 2;
/** Hundredths of a half step that a motor wanders up and down. */
const WANDER_CENTS = 11;
/** Its loudness wanders, too. */
const WANDER_GAIN = 0.14;
/** Seconds after which a motor that stands is taken off the desk. */
const DIES_AWAY = 0.4;
/** Hz. Above this lies the rushing of the brushes and the grease. */
const BRUSHES = { pitch: 2400, q: 0.45 } as const;

export class GearVoice {
  private readonly speed: ConstantSourceNode;
  private readonly turns: Knob;
  private readonly level: Knob;
  private readonly tone: Knob;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly end: GainNode;
  /** When it was heard last. NaN as long as nobody listens to it. */
  private heardAt = NaN;

  constructor(
    ctx: BaseAudioContext,
    private readonly train: GearTrain,
    kit: Required<Pick<Kit, 'hiss' | 'wander'>>,
    private readonly out: AudioNode,
    seed: number,
  ) {
    const random = createRandom(seed);
    const { meshes, rough } = train;
    this.speed = new ConstantSourceNode(ctx, { offset: 0 });
    const wander = new AudioBufferSourceNode(ctx, { buffer: kit.wander, loop: true });
    const hiss = new AudioBufferSourceNode(ctx, { buffer: kit.hiss, loop: true });
    const cents = gainNode(ctx, WANDER_CENTS);
    wander.connect(cents);

    const level = gainNode(ctx, 0);
    const alive = gainNode(ctx, 1);
    const wavering = gainNode(ctx, WANDER_GAIN);
    wander.connect(wavering).connect(alive.gain);
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 800, Q: 0.6 });
    often(tone.frequency);
    tone.connect(alive).connect(level);
    this.end = level;

    // The rushing comes in the beat of the teeth, not evenly: that is what makes it grind.
    const brushes = new BiquadFilterNode(ctx, {
      type: 'bandpass',
      frequency: BRUSHES.pitch,
      Q: BRUSHES.q,
    });
    const beat = gainNode(ctx, 0.55);
    hiss
      .connect(brushes)
      .connect(beat)
      .connect(gainNode(ctx, 5 * rough))
      .connect(tone);

    const share = (1 - 0.35 * rough) / Math.hypot(...meshes.map(({ gain }) => gain));
    this.sources = meshes.map((mesh, i) => {
      const gears = new OscillatorNode(ctx, {
        frequency: 0,
        periodicWave: waveOf(ctx, mesh, seed % PAIR),
      });
      often(gears.frequency);
      often(gears.detune);
      this.speed.connect(gainNode(ctx, mesh.turns)).connect(gears.frequency);
      cents.connect(gears.detune);
      gears.connect(gainNode(ctx, mesh.gain * share)).connect(tone);
      if (i === meshes.length - 1) gears.connect(gainNode(ctx, 0.3)).connect(beat.gain);
      return gears;
    });
    for (const source of [this.speed, ...this.sources]) source.start();
    // Two motors never begin at the same place.
    wander.start(0, random() * kit.wander.duration);
    hiss.start(0, random() * kit.hiss.duration);
    this.sources.push(this.speed, wander, hiss);

    this.turns = new Knob(this.speed.offset);
    this.level = new Knob(level.gain);
    this.tone = new Knob(tone.frequency);
  }

  /** `turns` a second of the moved part, `load` from 0 to 1, `pitch` below 1 for slow motion. */
  set(turns: number, load: number, pitch: number, now: number): void {
    const db = motorDb(this.train, turns, load);
    this.level.turn(db === null ? 0 : fromDb(db), now);
    // It dies away at the pitch that it had.
    if (db === null) return this.restSince(now);
    if (Number.isNaN(this.heardAt)) this.end.connect(this.out);
    this.heardAt = now;
    this.turns.turn(Math.abs(turns) * pitch, now);
    this.tone.turn(motorBrightness(this.train, turns, load) * Math.sqrt(pitch), now);
  }

  /** Most motors stand most of the time. The browser works nothing out that goes nowhere. */
  private restSince(now: number): void {
    if (Number.isNaN(this.heardAt) || now - this.heardAt < DIES_AWAY) return;
    this.end.disconnect();
    this.heardAt = NaN;
  }

  stop(): void {
    for (const source of this.sources) source.stop();
  }
}

/**
 * A new value 375 times a second is often enough for a pitch. For every number of the sound anew, as
 * browsers do it by themselves, one robot costs several times as much.
 */
const often = (param: AudioParam): void => {
  param.automationRate = 'k-rate';
};

/** The browser needs a while for each wave, so every match after the first one takes the same again. */
const waves = new WeakMap<BaseAudioContext, Map<Mesh, PeriodicWave[]>>();

function waveOf(ctx: BaseAudioContext, mesh: Mesh, twin: number): PeriodicWave {
  const made = waves.get(ctx) ?? new Map<Mesh, PeriodicWave[]>();
  waves.set(ctx, made);
  const twins = made.get(mesh) ?? [];
  made.set(mesh, twins);
  return (twins[twin] ??= makeWave(ctx, mesh, createRandom(1 + twin)));
}

/** One turn of the part with the teeth. Its loudness as a whole is 1. */
function makeWave(ctx: BaseAudioContext, { teeth, uneven }: Mesh, random: Random): PeriodicWave {
  const length = teeth * HARMONICS.length + BESIDE.length + 1;
  const [real, imag] = [new Float32Array(length), new Float32Array(length)];
  const add = (partial: number, gain: number): void => {
    const phase = 2 * Math.PI * random();
    real[partial]! += gain * Math.cos(phase);
    imag[partial]! += gain * Math.sin(phase);
  };
  HARMONICS.forEach((gain, i) => {
    const partial = teeth * (i + 1);
    add(partial, gain);
    for (const [turns, share] of BESIDE) {
      // At real gearboxes the tones below and above are never equal.
      add(partial - turns, gain * share * uneven * (0.5 + random()));
      add(partial + turns, gain * share * uneven * (0.5 + random()));
    }
  });
  let power = 0;
  for (let i = 0; i < length; i++) power += (real[i]! ** 2 + imag[i]! ** 2) / 2;
  const whole = 1 / Math.sqrt(power);
  for (let i = 0; i < length; i++) {
    real[i]! *= whole;
    imag[i]! *= whole;
  }
  return new PeriodicWave(ctx, { real, imag, disableNormalization: true });
}
