/** Short sounds of things that meet: foam, plastic, rubber, and the metal of the robots. */
import { createRandom, type Random } from '../../shared/random';
import { fadeOut, puff, ring, silence, type Mode, type Puff, type Wave } from './dsp';

interface Knock {
  readonly seconds: number;
  /** What rings, and for how long. */
  readonly modes: readonly Mode[];
  readonly puffs?: readonly Puff[];
  /**
   * Loose parts strike again right after the first blow: how many times, within how many seconds.
   * Each of them is weaker than the one before.
   */
  readonly rattles?: { readonly times: number; readonly within: number; readonly gain: number };
  /** Seconds of the first touch. Soft things touch for longer, and that takes the high tones away. */
  readonly soft: number;
}

const mode = (pitch: number, gain: number, lasts: number): Mode => ({ pitch, gain, lasts });

/** A frame of aluminium bars, bolted together, with plates and shafts. The bolts take the ringing away. */
const FRAME: readonly Mode[] = [
  mode(146, 0.8, 0.13),
  mode(232, 0.9, 0.12),
  mode(389, 0.75, 0.1),
  mode(571, 0.6, 0.085),
  mode(842, 0.5, 0.075),
  mode(1190, 0.42, 0.06),
  mode(1713, 0.3, 0.05),
  mode(2390, 0.22, 0.042),
  mode(3270, 0.15, 0.034),
  mode(4480, 0.1, 0.028),
];
/** The thin walls of a plastic box, open at the top. */
const BOX: readonly Mode[] = [
  mode(212, 0.7, 0.075),
  mode(348, 1, 0.085),
  mode(505, 0.75, 0.07),
  mode(787, 0.45, 0.05),
  mode(1160, 0.28, 0.036),
  mode(1720, 0.14, 0.024),
];

/** Pieces of 2 to 4 grams: hardly more than a dull pat. */
const KNOCKS = {
  'foam-mat': {
    seconds: 0.11,
    soft: 0.006,
    modes: [mode(168, 1, 0.045), mode(265, 0.6, 0.035), mode(430, 0.25, 0.022)],
    puffs: [{ rises: 0.003, lasts: 0.05, gain: 0.34, from: 180, to: 1100 }],
  },
  'foam-foam': {
    seconds: 0.1,
    soft: 0.005,
    modes: [mode(236, 1, 0.035), mode(390, 0.55, 0.028)],
    puffs: [{ rises: 0.003, lasts: 0.045, gain: 0.45, from: 300, to: 1700 }],
  },
  'foam-box': {
    seconds: 0.16,
    soft: 0.0022,
    modes: BOX,
    puffs: [{ rises: 0.002, lasts: 0.04, gain: 0.2, from: 300, to: 2200 }],
  },
  /** Soft pads close around foam, and it creaks a little. */
  grab: {
    seconds: 0.16,
    soft: 0.004,
    modes: [mode(310, 0.35, 0.03), mode(1450, 0.05, 0.02)],
    puffs: [
      { rises: 0.03, lasts: 0.075, gain: 0.5, from: 500, to: 2100 },
      { at: 0.045, rises: 0.012, lasts: 0.05, gain: 0.35, from: 900, to: 3000 },
    ],
  },
  /** The fingers meet with nothing in between. */
  clack: {
    seconds: 0.08,
    soft: 0.0008,
    modes: [mode(905, 0.8, 0.028), mode(1620, 0.6, 0.02), mode(2870, 0.3, 0.013)],
    puffs: [{ rises: 0.0005, lasts: 0.012, gain: 0.2, from: 1200, to: 6000 }],
  },
  /** A wheel runs against the rubber of the bumper or falls off it, and the robot shakes. */
  bump: {
    seconds: 0.32,
    soft: 0.0035,
    modes: [mode(84, 1.5, 0.14), mode(121, 1.1, 0.11), ...FRAME.map(quieter(0.42))],
    puffs: [{ rises: 0.002, lasts: 0.08, gain: 0.32, from: 120, to: 900 }],
    rattles: { times: 7, within: 0.13, gain: 0.32 },
  },
  /** Two frames of metal, with everything on them. */
  crash: {
    seconds: 0.5,
    soft: 0.0007,
    modes: [...FRAME, mode(6100, 0.05, 0.02)],
    puffs: [{ rises: 0.001, lasts: 0.09, gain: 0.45, from: 250, to: 5200 }],
    rattles: { times: 9, within: 0.2, gain: 0.45 },
  },
  /** The clear panels of the field wall are large and thin, so they boom. */
  wall: {
    seconds: 0.5,
    soft: 0.0018,
    modes: [
      mode(97, 1.2, 0.3),
      mode(163, 1, 0.26),
      mode(251, 0.8, 0.2),
      mode(382, 0.55, 0.15),
      mode(610, 0.35, 0.1),
      ...FRAME.slice(4).map(quieter(0.55)),
    ],
    puffs: [{ rises: 0.001, lasts: 0.06, gain: 0.3, from: 200, to: 2600 }],
    rattles: { times: 6, within: 0.16, gain: 0.35 },
  },
  /** A chain jumps off its sprocket, or a servo loses its teeth. */
  snap: {
    seconds: 0.6,
    soft: 0.0004,
    modes: [
      mode(1250, 0.7, 0.05),
      mode(2140, 0.8, 0.045),
      mode(3380, 0.7, 0.035),
      mode(5050, 0.4, 0.025),
      ...FRAME.slice(0, 4).map(quieter(0.7)),
    ],
    puffs: [{ rises: 0.0005, lasts: 0.05, gain: 0.5, from: 1500, to: 8000 }],
    rattles: { times: 16, within: 0.42, gain: 0.6 },
  },
} as const satisfies Record<string, Knock>;

function quieter(share: number): (mode: Mode) => Mode {
  return (one) => ({ ...one, gain: one.gain * share });
}

export type KnockName = keyof typeof KNOCKS;
export const KNOCK_NAMES = Object.keys(KNOCKS) as readonly KnockName[];

/** Nothing falls twice in the same way: every take has slightly other tones and another rattle. */
export function knock(name: KnockName, take: number, rate: number): Wave {
  const { seconds, modes, puffs, soft, rattles }: Knock = KNOCKS[name];
  const random = createRandom(1000 * KNOCK_NAMES.indexOf(name) + take);
  const wave = silence(seconds, rate);
  strike(wave, rate, random, { modes, soft }, 0, 1);
  for (const one of puffs ?? []) puff(wave, rate, random, one);
  if (rattles) {
    // Small parts are light: they ring higher, and they are done sooner.
    const parts = modes.filter(({ pitch }) => pitch > 500);
    for (let i = 0; i < rattles.times; i++) {
      const at = rattles.within * ((i + 0.3 + 0.7 * random()) / rattles.times);
      const strength = rattles.gain * (1 - at / rattles.within) * (0.4 + 0.6 * random());
      strike(wave, rate, random, { modes: parts, soft: 0.0004 }, at, strength);
    }
  }
  return fadeOut(wave, rate, 0.02);
}

function strike(
  wave: Wave,
  rate: number,
  random: Random,
  { modes, soft }: Pick<Knock, 'modes' | 'soft'>,
  at: number,
  strength: number,
): void {
  for (const one of modes) {
    const pitch = one.pitch * (0.94 + 0.12 * random());
    const gain = one.gain * (0.6 + 0.8 * random());
    ring(wave, rate, { ...one, pitch, gain }, at, strength, soft);
  }
}
