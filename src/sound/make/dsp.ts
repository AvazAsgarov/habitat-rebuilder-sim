/** Building blocks for sounds that are worked out once, as plain numbers from -1 to 1. */
import type { Random } from '../../shared/random';

/** One channel of a sound. */
export type Wave = Float32Array<ArrayBuffer>;

/** How a filter shapes what goes through it. The formulas are the usual ones of R. Bristow-Johnson. */
export type FilterKind = 'low' | 'high' | 'band';

const TAU = 2 * Math.PI;
/** A level of -60 dB: the usual end of a sound that dies away. */
const SILENT = 1e-3;

export const silence = (seconds: number, rate: number): Wave =>
  new Float32Array(Math.ceil(seconds * rate));

export const fromDb = (db: number): number => 10 ** (db / 20);
export const toDb = (value: number): number => 20 * Math.log10(Math.max(value, 1e-9));

/** Something that rings: a bar, a plate, the air in a box. */
export interface Mode {
  /** Hz */
  readonly pitch: number;
  readonly gain: number;
  /** Seconds until it has died away by 60 dB. */
  readonly lasts: number;
}

/** Strikes one mode at a time in seconds. A soft start takes the click away. */
export function ring(wave: Wave, rate: number, mode: Mode, at = 0, strength = 1, soft = 0): void {
  const from = Math.round(at * rate);
  const fade = SILENT ** (1 / (mode.lasts * rate));
  const step = (TAU * mode.pitch) / rate;
  if (mode.pitch > rate * 0.45) return;
  const softly = Math.max(1, soft * rate);
  // Turning a pointer is much cheaper than one sine for every number.
  const [cos, sin] = [Math.cos(step), Math.sin(step)];
  let x = 1;
  let y = 0;
  let size = mode.gain * strength;
  const end = Math.min(wave.length, from + Math.ceil(mode.lasts * 1.2 * rate));
  for (let i = Math.max(0, from); i < end; i++) {
    const passed = i - from;
    const rise = passed < softly ? 0.5 - 0.5 * Math.cos((Math.PI * passed) / softly) : 1;
    wave[i]! += y * size * rise;
    const next = x * cos - y * sin;
    y = y * cos + x * sin;
    x = next;
    size *= fade;
  }
}

/** Runs a second-order filter over a wave, in place. */
export function filter(wave: Wave, rate: number, kind: FilterKind, pitch: number, q = 0.707): Wave {
  const w = (TAU * Math.min(pitch, rate * 0.45)) / rate;
  const [cos, alpha] = [Math.cos(w), Math.sin(w) / (2 * q)];
  const a0 = 1 + alpha;
  const [b0, b1, b2] = {
    low: [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
    high: [(1 + cos) / 2, -1 - cos, (1 + cos) / 2],
    band: [alpha, 0, -alpha],
  }[kind].map((b) => b / a0) as [number, number, number];
  const [a1, a2] = [(-2 * cos) / a0, (1 - alpha) / a0];
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < wave.length; i++) {
    const x = wave[i]!;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    wave[i] = y;
  }
  return wave;
}

export interface Puff {
  /** Seconds from the start of the wave. */
  readonly at?: number;
  readonly rises: number;
  /** Seconds until it has died away by 60 dB. */
  readonly lasts: number;
  readonly gain: number;
  /** Only what lies between these two pitches, in Hz. */
  readonly from: number;
  readonly to: number;
}

/** A short breath of noise: rubbing, breathing, foam that gives way. */
export function puff(wave: Wave, rate: number, random: Random, one: Puff): void {
  const { at = 0, rises, lasts, gain, from, to } = one;
  const own = silence(rises + lasts, rate);
  const up = Math.max(1, rises * rate);
  const fade = SILENT ** (1 / (lasts * rate));
  let size = 1;
  for (let i = 0; i < own.length; i++) {
    if (i >= up) size *= fade;
    own[i] = (2 * random() - 1) * (i < up ? i / up : size);
  }
  filter(filter(own, rate, 'high', from), rate, 'low', to);
  // What the filters take away is given back, so that the gain means the same for every pitch.
  mix(wave, own, Math.round(at * rate), gain * Math.sqrt(rate / 2 / (to - from)));
}

/** Adds one wave to another. What does not fit is left out. */
export function mix(wave: Wave, other: Wave, from = 0, gain = 1): void {
  const end = Math.min(other.length, wave.length - from);
  for (let i = Math.max(0, -from); i < end; i++) wave[from + i]! += gain * other[i]!;
}

/** The end of a wave goes softly to zero, so that it does not click. */
export function fadeOut(wave: Wave, rate: number, seconds: number): Wave {
  const count = Math.min(wave.length, Math.round(seconds * rate));
  for (let i = 0; i < count; i++) wave[wave.length - 1 - i]! *= i / count;
  return wave;
}

/** Makes a wave that can be played round and round: its end melts into its beginning. */
export function loop(wave: Wave, rate: number, seconds: number): Wave {
  const lap = Math.round(seconds * rate);
  const length = wave.length - lap;
  const out = wave.slice(0, length);
  for (let i = 0; i < lap; i++) {
    const share = i / lap;
    out[i] = Math.sqrt(share) * wave[i]! + Math.sqrt(1 - share) * wave[length + i]!;
  }
  return out;
}

export const peakOf = (wave: Wave): number =>
  wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

export function scaled(wave: Wave, gain: number): Wave {
  for (let i = 0; i < wave.length; i++) wave[i]! *= gain;
  return wave;
}

/** The ear puts together what comes within this time. */
const EAR_SECONDS = 0.1;

/**
 * How loud a sound seems, in dB: its loudest tenth of a second, without the low notes that ears and
 * small speakers hardly notice. A click with a high peak is not loud, a long tone is.
 */
export function loudnessOf(wave: Wave, rate: number): number {
  const heard = filter(wave.slice(), rate, 'high', 200, 0.5);
  const window = Math.round(EAR_SECONDS * rate);
  let sum = 0;
  let most = 0;
  for (let i = 0; i < heard.length; i++) {
    sum += heard[i]! ** 2;
    if (i >= window) sum -= heard[i - window]! ** 2;
    most = Math.max(most, sum);
  }
  return toDb(Math.sqrt(most / window));
}

/** Brings waves that belong together to a loudness, all by the same factor. */
export function atLoudness<T extends readonly Wave[]>(waves: T, rate: number, db: number): T {
  const now = Math.max(...waves.map((wave) => loudnessOf(wave, rate)));
  for (const wave of waves) scaled(wave, fromDb(db - now));
  return waves;
}
