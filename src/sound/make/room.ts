/** What sounds go through: the body of a robot, and the hall. */
import { createRandom } from '../../shared/random';
import { fadeOut, filter, loop, mix, puff, ring, scaled, silence, type Wave } from './dsp';

/**
 * How the frame of a robot answers a very short tap. Everything its motors do goes through the frame
 * into the air, so this gives a robot its colour, whatever the speed of the motors.
 */
export function robotBody(rate: number, take: number): Wave {
  const random = createRandom(40 + take);
  const wave = silence(0.05, rate);
  // Most of it passes without ringing.
  wave[0] = 1;
  const count = 26;
  for (let i = 0; i < count; i++) {
    const pitch = 190 * 26 ** ((i + random()) / count);
    ring(wave, rate, {
      pitch,
      gain: (random() < 0.5 ? -1 : 1) * 0.085 * (0.4 + random()),
      lasts: 0.055 * (300 / pitch) ** 0.35,
    });
  }
  // What goes through is as loud behind it as before, only of another colour.
  return scaled(fadeOut(wave, rate, 0.01), 1 / Math.hypot(...wave));
}

/** A sports hall with a wooden floor and people in it. Lengths in metres. */
const HALL = { long: 34, wide: 19, high: 8, lasts: 1.35 } as const;
const SPEED_OF_SOUND = 343;

/**
 * How the hall answers a clap, for the left and the right ear: first a few walls, then a cloud. High
 * tones die sooner, because the air and the people swallow them.
 */
export function hall(rate: number): readonly [Wave, Wave] {
  const ear = (side: number): Wave => {
    const random = createRandom(90 + side);
    const wave = silence(HALL.lasts, rate);
    for (const [distance, gain] of [
      [2 * HALL.high * 0.6, 0.5],
      [HALL.wide * (0.8 + 0.12 * side), 0.42],
      [HALL.wide * (1.25 - 0.1 * side), 0.36],
      [HALL.long * (0.75 + 0.07 * side), 0.3],
      [HALL.long * 1.1, 0.24],
      [HALL.long * (1.35 - 0.06 * side), 0.2],
    ] as const) {
      const at = distance / SPEED_OF_SOUND;
      puff(wave, rate, random, { at, rises: 2e-4, lasts: 0.012, gain, from: 150, to: 5000 });
    }
    // Four bands, each with its own time to die away.
    for (const [from, to, share, gain] of [
      [120, 500, 1, 0.3],
      [500, 1500, 0.92, 0.3],
      [1500, 4000, 0.7, 0.24],
      [4000, 9000, 0.42, 0.14],
    ] as const) {
      const lasts = HALL.lasts * share;
      puff(wave, rate, random, { at: 0.022, rises: 0.03, lasts, gain, from, to });
    }
    return fadeOut(wave, rate, 0.1);
  };
  return [ear(0), ear(1)];
}

/** Even noise that never ends: brushes, wheels on foam. */
export function hiss(rate: number): Wave {
  const random = createRandom(3);
  const wave = silence(2.3, rate);
  for (let i = 0; i < wave.length; i++) wave[i] = 0.5 * (2 * random() - 1);
  return loop(wave, rate, 0.3);
}

/** A line that wanders slowly between -1 and 1: no motor runs quite evenly. */
export function wander(rate: number): Wave {
  const random = createRandom(5);
  const wave = silence(7, rate);
  // Slow and large, and a little that is quick.
  for (const [turnsPerSecond, gain] of [
    [1.7, 0.7],
    [9, 0.3],
  ] as const) {
    const layer = silence(7, rate);
    const stride = Math.round(rate / turnsPerSecond);
    let [from, to] = [0, 0];
    for (let i = 0; i < layer.length; i++) {
      const at = i % stride;
      if (at === 0) [from, to] = [to, 2 * random() - 1];
      const share = 0.5 - 0.5 * Math.cos((Math.PI * at) / stride);
      layer[i] = from + (to - from) * share;
    }
    mix(wave, layer, 0, gain);
  }
  return loop(wave, rate, 1);
}

/** Spectators: many people who talk at the same time, too far away to be understood. */
const PEOPLE = 26;
/** Enough for speech from across a hall, and a quarter of the work. */
export const CROWD_RATE = 16000;
const CROWD_SECONDS = 11;

export function crowd(): readonly [Wave, Wave] {
  const rate = CROWD_RATE;
  const ears = [silence(CROWD_SECONDS, rate), silence(CROWD_SECONDS, rate)] as const;
  for (let person = 0; person < PEOPLE; person++) {
    const place = (person + 0.5) / PEOPLE;
    const voice = talk(rate, person);
    // Whoever sits farther away sounds duller and more quietly.
    const far = 0.35 + 0.65 * (((person * 7) % PEOPLE) / PEOPLE);
    filter(voice, rate, 'low', 3600 - 1900 * far);
    mix(ears[0], voice, 0, (1.2 - far) * Math.cos((place * Math.PI) / 2));
    mix(ears[1], voice, 0, (1.2 - far) * Math.sin((place * Math.PI) / 2));
  }
  return [loop(ears[0], rate, 1), loop(ears[1], rate, 1)];
}

/** The first two tones of a few vowels, in Hz. */
const VOWELS = [
  [730, 1090],
  [530, 1840],
  [390, 1990],
  [570, 840],
  [440, 1020],
  [640, 1190],
] as const;

/** One person: syllables in a row, then a breath, then the next sentence. */
function talk(rate: number, person: number): Wave {
  const random = createRandom(500 + person);
  const out = silence(CROWD_SECONDS, rate);
  // Children and adults.
  const voice = 105 * 2.6 ** random();
  let at = -1.5 * random();
  while (at < CROWD_SECONDS) {
    const syllables = 4 + Math.floor(9 * random());
    for (let i = 0; i < syllables && at < CROWD_SECONDS; i++) {
      const seconds = 0.11 + 0.13 * random();
      const pitch = voice * (1.12 - 0.22 * (i / syllables)) * (0.93 + 0.14 * random());
      const vowel = VOWELS[Math.floor(random() * VOWELS.length)]!;
      if (at > 0)
        mix(out, syllable(rate, random, { seconds, pitch, vowel }), Math.round(at * rate));
      at += seconds * (0.85 + 0.3 * random());
    }
    at += 0.3 + 1.6 * random() ** 2;
  }
  return out;
}

function syllable(
  rate: number,
  random: () => number,
  one: { readonly seconds: number; readonly pitch: number; readonly vowel: readonly number[] },
): Wave {
  const wave = silence(one.seconds, rate);
  let turned = random();
  for (let i = 0; i < wave.length; i++) {
    const share = i / wave.length;
    turned += (one.pitch * (1 + 0.04 * Math.sin(3 * share))) / rate;
    // The vocal cords open slowly and snap shut, with some breath in between.
    const cords = 1 - 2 * (turned % 1) ** 2;
    wave[i] = (cords + 0.25 * (2 * random() - 1)) * Math.sin(Math.PI * share) ** 0.8;
  }
  const size = one.pitch > 180 ? 1.15 : 1;
  const out = silence(one.seconds, rate);
  one.vowel.forEach((tone, i) => {
    mix(out, filter(wave.slice(), rate, 'band', tone * size, 5), 0, i === 0 ? 1 : 0.5);
  });
  mix(out, filter(wave.slice(), rate, 'band', 2700, 3), 0, 0.12);
  return out;
}
