/** Makes every sound of the simulator, one after the other. It runs beside the page, see maker.ts. */
import { atLoudness, peakOf, type Wave } from './dsp';
import { knock, KNOCK_NAMES, type KnockName } from './knocks';
import { crowd, CROWD_RATE, hall, hiss, robotBody, wander } from './room';
import { SIGNALS, type Signal } from './signals';

/** Two robots of the same kind still do not sound alike. */
const BODIES = 2;
const TAKES = 4;
/** The browser takes nothing slower, and a line that wanders needs no more. */
const WANDER_RATE = 8000;
/** All signals and blows have this loudness, so `levels.ts` alone says how loud each one is. */
export const KIT_DB = -20;

export type Made = { readonly rate: number; readonly waves: readonly Wave[] } & (
  | { readonly kind: 'signal'; readonly name: Signal }
  /** The takes of one blow. */
  | { readonly kind: 'knock'; readonly name: KnockName }
  /** For `hall` and `crowd` the two ears, for `body` one for each robot. */
  | { readonly kind: 'hiss' | 'wander' | 'body' | 'hall' | 'crowd' }
);

/** What is needed first comes first: the motors, then the countdown. */
export function* makeSounds(rate: number): Generator<Made> {
  yield { kind: 'hiss', rate, waves: [hiss(rate)] };
  yield { kind: 'wander', rate: WANDER_RATE, waves: [wander(WANDER_RATE)] };
  const bodies = Array.from({ length: BODIES }, (_, take) => robotBody(rate, take));
  yield { kind: 'body', rate, waves: bodies };
  for (const name of Object.keys(SIGNALS) as Signal[]) {
    yield { kind: 'signal', name, rate, waves: atLoudness([SIGNALS[name](rate)], rate, KIT_DB) };
  }
  for (const name of KNOCK_NAMES) {
    const takes = Array.from({ length: TAKES }, (_, take) => rounded(knock(name, take, rate)));
    yield { kind: 'knock', name, rate, waves: atLoudness(takes, rate, KIT_DB) };
  }
  yield { kind: 'hall', rate, waves: hall(rate) };
}

/** Takes a second to make, and only a tournament needs it. */
export const makeCrowd = (): Made => ({
  kind: 'crowd',
  rate: CROWD_RATE,
  waves: atLoudness(crowd(), CROWD_RATE, KIT_DB),
});

/** How far a blow is pressed together. */
const PRESS = 2.2;

/**
 * The first moment of a blow is a high thin peak that says little to the ear and takes all the room
 * there is. Pressed together like this, as every recording does it, the blow is as loud and smaller.
 */
function rounded(wave: Wave): Wave {
  const most = peakOf(wave);
  for (let i = 0; i < wave.length; i++) wave[i] = Math.tanh((PRESS * wave[i]!) / most);
  return wave;
}
