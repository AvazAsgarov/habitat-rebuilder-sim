/**
 * The signals of a match, all played on the same instrument: bars of wood under soft mallets, as on
 * a marimba. The notes come from one scale, D major without its half steps, so that whatever sounds
 * together fits together. Only a loss leaves the scale. A penalty is the referee's whistle.
 */
import { createRandom } from '../../shared/random';
import { fadeOut, filter, puff, ring, silence, type Wave } from './dsp';

const NOTES = {
  A3: 220,
  D4: 293.66,
  F4: 349.23,
  A4: 440,
  D5: 587.33,
  E5: 659.26,
  Fs5: 739.99,
  A5: 880,
  B5: 987.77,
  D6: 1174.66,
  Fs6: 1479.98,
} as const;
type Note = keyof typeof NOTES;

interface Stroke {
  readonly note: Note;
  /** Seconds. */
  readonly at?: number;
  readonly strength?: number;
  /** Hardness of the mallet, 0 to 1: a hard one wakes more of the high tones. */
  readonly hard?: number;
  /** How long the bar rings compared with a free one. A hand on it makes it short. */
  readonly rings?: number;
}

/** Makers tune the bars of a marimba so that their second tone is 4 and their third 10 times as high. */
const PARTIALS = [
  { times: 1, gain: 1, lasts: 1.15 },
  { times: 3.98, gain: 0.3, lasts: 0.32 },
  { times: 9.85, gain: 0.12, lasts: 0.1 },
] as const;
/** The tube under a bar answers the bar's own tone, and a little its third one. */
const TUBE = { times: 3, gain: 0.05, lasts: 0.4 } as const;
/** The wood of the frame, short and dull. It makes the stroke sound like a stroke. */
const FRAME = [
  { pitch: 178, gain: 0.16, lasts: 0.07 },
  { pitch: 317, gain: 0.12, lasts: 0.05 },
  { pitch: 540, gain: 0.07, lasts: 0.035 },
] as const;
/** Two bars never have quite the same pitch. A second one beside the first makes the tone alive. */
const BESIDE = 1.0011;

function strike(wave: Wave, rate: number, random: () => number, stroke: Stroke): void {
  const { note, at = 0, strength = 1, hard = 0.4, rings = 1 } = stroke;
  const pitch = NOTES[note];
  // High bars ring for a shorter time than low ones.
  const lasts = rings * (NOTES.A4 / pitch) ** 0.7;
  const soft = 0.0028 - 0.0018 * hard;
  for (const partial of [...PARTIALS, TUBE]) {
    const share = partial.times === 1 ? 1 : 0.35 + 1.3 * hard;
    const mode = {
      pitch: pitch * partial.times,
      gain: partial.gain * share,
      lasts: Math.max(0.03, partial.lasts * lasts),
    };
    ring(wave, rate, mode, at, strength * 0.62, soft);
    ring(wave, rate, { ...mode, pitch: mode.pitch * BESIDE }, at, strength * 0.38, soft);
  }
  for (const mode of FRAME) ring(wave, rate, mode, at, strength, soft);
  puff(wave, rate, random, {
    at,
    rises: 0.001,
    lasts: 0.022,
    gain: strength * (0.05 + 0.1 * hard),
    from: 500,
    to: 2500 + 3500 * hard,
  });
}

const played = (seconds: number, strokes: readonly Stroke[]) => (rate: number) => {
  const random = createRandom(strokes.length);
  const wave = silence(seconds, rate);
  for (const stroke of strokes) strike(wave, rate, random, stroke);
  return fadeOut(wave, rate, 0.05);
};

/** The same notes one after the other, so many seconds apart. */
const roll = (notes: readonly Note[], apart: number, stroke: Omit<Stroke, 'note'> = {}): Stroke[] =>
  notes.map((note, i) => ({ ...stroke, note, at: (stroke.at ?? 0) + i * apart }));

/**
 * A whistle with a small ball inside. The tone slides up and down again, and the ball that runs
 * round makes it tremble. Measured whistles sing at about 3300 Hz. This one is a little lower and
 * has little above its own tone, because that is where ears are most easily hurt.
 */
const WHISTLE = { pitch: 2950, trembles: 31, seconds: 0.3, slides: 0.09 } as const;

function whistle(rate: number): Wave {
  const { pitch, trembles, seconds, slides } = WHISTLE;
  const random = createRandom(7);
  const wave = silence(seconds + 0.02, rate);
  const breath = silence(seconds + 0.02, rate);
  for (let i = 0; i < breath.length; i++) breath[i] = 2 * random() - 1;
  filter(breath, rate, 'band', pitch, 2.5);
  let turned = 0;
  let ball = 0;
  for (let i = 0; i < wave.length; i++) {
    const t = i / rate;
    const start = Math.min(1, t / 0.03);
    const end = Math.min(1, Math.max(0, seconds - t) / 0.06);
    // The ball runs faster as soon as the air flows, and never quite evenly.
    ball += (trembles * (0.8 + 0.25 * start + 0.12 * Math.sin(9 * t))) / rate;
    const near = 0.5 + 0.5 * Math.cos(2 * Math.PI * ball);
    const slide = 1 - slides * ((1 - start) ** 2 + 0.7 * (1 - end) ** 2);
    turned += (pitch * slide * (1 - 0.012 * near)) / rate;
    const size = start * end ** 1.5 * (1 - 0.62 * near ** 1.4);
    const angle = 2 * Math.PI * turned;
    wave[i] =
      size * (Math.sin(angle) + 0.07 * Math.sin(2 * angle) + 0.02 * Math.sin(3 * angle)) +
      size * 0.5 * breath[i]!;
  }
  return wave;
}

/** Everything that the match can say, and how it is made. */
export const SIGNALS = {
  /** Three, two, one. */
  count: played(0.55, [{ note: 'D5', hard: 0.45, rings: 0.55 }]),
  /** An octave higher than the counting, and with the most behind it. */
  start: played(1.5, [
    { note: 'D4', strength: 0.55, hard: 0.5 },
    { note: 'A4', strength: 0.5, hard: 0.5 },
    { note: 'D5', strength: 0.75, hard: 0.55 },
    { note: 'A5', strength: 0.7, hard: 0.6 },
    { note: 'D6', strength: 0.95, hard: 0.65, rings: 1.4 },
  ]),
  /** A tap for each of the last seconds. */
  tick: played(0.3, [{ note: 'A4', hard: 0.3, rings: 0.3 }]),
  /** Down to the lowest bar: it is over. */
  end: played(1.9, [
    ...roll(['D6', 'A5', 'Fs5'], 0.085, { strength: 0.6, hard: 0.5, rings: 0.7 }),
    { note: 'D5', at: 0.255, strength: 0.75, hard: 0.5 },
    { note: 'A4', at: 0.255, strength: 0.6, hard: 0.4 },
    { note: 'D4', at: 0.262, strength: 0.9, hard: 0.45 },
    { note: 'A3', at: 0.27, strength: 0.5, hard: 0.3 },
  ]),
  /** Half a minute left: two taps on the door. */
  'last-seconds': played(0.6, roll(['A5', 'A5'], 0.13, { hard: 0.35, rings: 0.45 })),
  /** The higher the piece, the higher the note. */
  'block-1': played(0.6, [{ note: 'Fs5', hard: 0.3, rings: 0.7 }]),
  'block-2': played(0.6, [{ note: 'A5', hard: 0.3, rings: 0.7 }]),
  cone: played(0.6, [{ note: 'D6', hard: 0.3, rings: 0.8 }]),
  /** Up the whole tree. */
  tree: played(1.2, [
    ...roll(['D5', 'Fs5', 'A5'], 0.075, { strength: 0.75, hard: 0.4, rings: 0.8 }),
    { note: 'D6', at: 0.225, strength: 0.9, hard: 0.5 },
    { note: 'Fs6', at: 0.3, strength: 0.45, hard: 0.45 },
  ]),
  /** Two low notes with a hand on the bars. */
  loss: played(0.6, [
    { note: 'A4', hard: 0.1, rings: 0.3, strength: 0.9 },
    { note: 'F4', at: 0.13, hard: 0.1, rings: 0.4 },
  ]),
  ahead: played(0.7, [
    { note: 'D5', hard: 0.45, rings: 0.4, strength: 0.8 },
    { note: 'A5', at: 0.1, hard: 0.5, rings: 0.8 },
  ]),
  behind: played(0.7, [
    { note: 'A4', hard: 0.25, rings: 0.4, strength: 0.8 },
    { note: 'D4', at: 0.1, hard: 0.25, rings: 0.6 },
  ]),
  whistle,
} as const satisfies Record<string, (rate: number) => Wave>;

export type Signal = keyof typeof SIGNALS;
